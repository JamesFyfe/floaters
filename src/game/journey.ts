import { Vector3 } from 'three'
import { journeyTuning as J, spotTuning } from '../config/tuning.ts'
import { firstDay, useGame, type Journey } from '../state/store.ts'
import { goals } from './guide.ts'
import { give, nearestString } from './light.ts'
import { checkpoint, discover, padSpot, placeStage, play, reach, resetWorld, sim, sing } from './sim.ts'
import { nextLevel, type Upgrade } from './upgrades.ts'
import { spark } from './life/world.ts'
import { thermalsNear } from './sky.ts'

export function fitUpgrade(u: Upgrade) {
  const { dock } = sim, { fitted, journey, set } = useGame.getState()
  if (dock?.t !== 1) return false
  const name = dock.giant.name, home = journey.giants[name], next = nextLevel(u, fitted)
  if (!home || home.left || !next || next.cost > home.light) return false
  const giants = { ...journey.giants, [name]: { ...home, light: home.light - next.cost } }
  set({ fitted: { ...fitted, [u.id]: (fitted[u.id] ?? 0) + 1 }, journey: { ...journey, giants } })
  play('fit')
  return true
}

function dimmest() {
  const { giants } = useGame.getState().journey
  let best = null
  for (const g of sim.giants) {
    const home = giants[g.name]
    if (!home || home.left || g.absent) continue
    if (!best || home.light < giants[best.name].light) best = g
  }
  return best ?? sim.giants[0]
}

export const goalId = () => goals[useGame.getState().goal].id

function toDen() {
  const { changing } = useGame.getState().journey
  if (changing.state !== 'found' || changing.given >= J.ember) return false
  if (sim.light.carried) return canGift() || sim.tod < J.warning
  return sim.tod < J.warning && !changing.given && !changing.visited
}

/** What to do now, in a few words. Empty when the prompt on screen already says it. No numbers: the bars show those. */
export function currentGoal() {
  const { goal, journey } = useGame.getState()
  const g = goals[goal]
  if (g.id !== 'journey') return g
  const { changing } = journey, { carried } = sim.light
  const name = dimmest().name, home = journey.giants[name]
  const short = home.light < J.nightCost, feeding = changing.state === 'found' && changing.given < J.ember
  const text = canRest() ? (short ? `${name} is still short of light` : '')
    : canGift() ? ''
    : toDen() ? (carried ? 'Take it to the Hunters’ den' : 'Follow the Hunters down')
    : sim.tod >= J.dusk ? `Land on ${name} to rest`
    : sim.tod >= J.warning ? `Dusk is near. Fly to ${name}`
    : feeding && changing.visited && !carried ? 'Bring light to the Hunters’ den'
    : short ? (carried ? `Take it to ${name}` : home.faltering ? `${name} is falling behind. Find her light` : `Find light for ${name}`)
    : feeding ? 'The Hunters’ den needs light'
    : 'The herd is ready for tonight'
  return { id: g.id, text }
}

const marker = new Vector3()
export function goalPlace(): Vector3 | null {
  const id = goalId(), p = sim.craft.pos
  if (id === 'column') {
    const c = thermalsNear(p.x, p.z, 1)[0]
    return marker.set(c.x, Math.min(1800, Math.max(-800, p.y)), c.z)
  }
  if (id === 'find' || id === 'photo' || id === 'call') return marker.copy(sim.giants[0].pos)
  if (id === 'land' || id === 'bring') return padSpot(sim.giants[0], marker)
  if (id === 'gather') return nearestString(p)
  if (id === 'journey' && toDen()) return marker.copy(sim.ember.pos)
  if (id === 'journey') return sim.light.carried || sim.tod >= J.warning ? padSpot(dimmest(), marker) : nearestString(p)
  if (id === 'spot' || id === 'chorus') return marker.set(spotTuning.x, 1200, spotTuning.z)
  if (id === 'free' && sim.nearest.d > 9000) return marker.copy(dimmest().pos)
  return null
}

export type Fate = 'steady' | 'faltering' | 'left' | 'joined'
/** What the dawn and ending screens show. `day` is the day that is starting. */
export const summary = {
  day: 1, giants: [] as { name: string; light: number; fate: Fate }[], born: 0, lost: 0, young: 0, brought: 0,
  ember: 'none' as 'none' | 'growing' | 'joined' | 'gone', story: '',
}

/** Starts the whole game again: only settings are kept. */
export function newJourney() {
  const journey = firstDay()
  useGame.getState().set({ journey, goal: 0, found: [], photos: [], fitted: {}, trust: {}, friends: 0, screen: 'fly', toasts: [], marker: null })
  resetWorld()
  checkpoint()
  Object.assign(summary, { day: 1, giants: [], born: 0, lost: 0, young: journey.young, brought: 0, ember: 'none', story: '' })
}

export function canGift() {
  const { ember, craft, light } = sim
  return !!ember.still && !ember.absent && !sim.dock && light.carried > 0 && sim.speed <= J.giftSpeed
    && craft.pos.distanceToSquared(ember.pos) <= J.giftRange ** 2 && useGame.getState().journey.changing.given < J.ember
}

export function gift() {
  if (!canGift()) return
  const { journey, set } = useGame.getState()
  const { light, ember, hunt } = sim
  const given = journey.changing.given + light.carried
  spark('gold', ember.pos, 90, { n: light.carried * 2, life: 5, kick: 22 })
  light.carried = 0
  ember.glow = 0.06 + given / J.ember * 0.4
  ember.sang = 0
  sing(ember, 0.6, true)
  if (hunt.mode === 'trail' || hunt.mode === 'chase') { hunt.mode = 'leave'; hunt.timer = 0 }
  set({ journey: { ...journey, changing: { state: 'found', given, visited: true }, carried: 0 } })
  discover('hunter.gift')
}

export function wake() { useGame.getState().set({ screen: 'fly' }) }
export function canRest() {
  const { journey } = useGame.getState()
  return !sim.resting && sim.dock?.t === 1 && sim.tod >= J.dusk && goalId() === 'journey' && journey.day < J.days && !journey.done
}
export function rest() {
  if (!canRest()) return
  give(0, true)
  sim.resting = J.fade
  checkpoint()
}

function summarize(journey: Journey, story: string, joined = false, previous = journey) {
  const { day, giants, young, changing } = journey
  const { bornToday: born, lostToday: lost, broughtToday: brought } = previous
  Object.assign(summary, { day, young, born, lost, brought, story })
  summary.ember = changing.state === 'ember' ? (giants.Ember.left ? 'none' : 'joined') : changing.state === 'gone' ? 'gone' : changing.state === 'found' ? 'growing' : 'none'
  summary.giants = []
  for (const [name, g] of Object.entries(giants)) {
    if (previous.giants[name]?.left) continue
    const fate = g.left ? 'left' : joined && name === 'Ember' ? 'joined' : g.faltering ? 'faltering' : 'steady'
    summary.giants.push({ name, light: g.light, fate })
  }
}

export function endNight() {
  const { journey, set, sandbox, goal, screen } = useGame.getState()
  if (screen !== 'fly' || goalId() !== 'journey' || journey.done || journey.day >= J.days) return
  const day = journey.day + 1, changing = { ...journey.changing }, giants = { ...journey.giants }
  let remaining = Object.values(giants).filter(g => !g.left).length
  let story = day === J.days ? 'The wall of the storm fills the sky.' : day === 2 ? 'All night the young slept in the folds of the Giants’ skin.'
    : day === 3 ? 'Something in the canyons has begun to sing.' : 'The red in the clouds is nearer this morning.'
  for (const [name, g] of Object.entries(giants)) {
    if (g.left) continue
    const faltering = !sandbox && g.light < J.nightCost
    const left = faltering && g.faltering && remaining > 1
    if (left) { remaining--; story = `${name} stayed in a quiet reach of cloud as the others went on.` }
    giants[name] = { light: sandbox ? g.light : Math.max(0, g.light - J.nightCost), faltering: faltering && !left, left }
  }
  const joined = changing.given >= J.ember && changing.state === 'found'
  if (joined) {
    changing.state = 'ember'
    giants.Ember = { light: J.emberLight, faltering: false, left: false }
    story = 'At sunrise a small Giant rose from the canyons and took her place beside the others.'
  } else if (day === J.days && changing.state !== 'ember') {
    changing.state = 'gone'
    story = 'The little light went out in the night and the pack is circling the place where it was.'
  } else if (day >= J.revealDay && changing.state === 'hidden') {
    changing.state = 'found'
    story = 'Far below, the Hunters are keeping watch over one of their own.'
  }
  const next = { ...journey, resume: undefined, day, giants, changing, taken: [], carried: sim.light.carried, broughtToday: 0, bornToday: 0, lostToday: 0 }
  summarize(next, story, joined, journey)
  sim.resting = sim.fade = 0
  set({ journey: next, goal: day === J.days ? goal + 1 : goal, screen: 'dawn', toasts: [] })
  placeStage()
  checkpoint()
}

function stepEnding() {
  const { journey, set } = useGame.getState()
  if (journey.done || goalId() !== 'free') return
  const names = Object.keys(journey.giants).filter(name => !journey.giants[name].left && name !== 'Ember')
  const last = names.pop()
  const who = names.length ? names.join(', ') + ' and ' + last : last
  const song = journey.giants.Ember?.left === false ? 'and Ember sings the highest note.' : 'and the whole sky answers.'
  summarize(journey, who ? `${who} ${names.length ? 'sing' : 'sings'} in the eye of the storm, ${song}`
    : 'Ember sings her first high note in the eye of the storm, and the whole sky answers.')
  set({ journey: { ...journey, done: true }, screen: 'end' })
}

export function stepJourney(_dt: number) {
  const { goal, journey, set } = useGame.getState()
  if (goals[goal].id === 'bring' && !sim.light.carried) set({ goal: goals.findIndex(g => g.id === 'gather') })
  if (journey.day >= J.days) { reach('journey'); stepEnding(); return }
  const { ember, craft, hunt } = sim
  if (!ember.still || ember.absent) return
  const near = craft.pos.distanceToSquared(ember.pos) < J.giftRange ** 2
  if (near && !journey.changing.visited) {
    discover('hunter.den')
    set({ journey: { ...journey, changing: { ...journey.changing, state: 'found', visited: true } } })
    return
  }
  if (journey.changing.state !== 'hidden') return
  let seen = near
  if (hunt.mode === 'carry') for (const h of sim.hunters) if (h.carry && h.pos.distanceToSquared(craft.pos) < J.sight ** 2) seen = true
  if (seen) {
    set({ journey: { ...journey, changing: { ...journey.changing, state: 'found' } } })
  }
}
