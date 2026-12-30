import { Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { flightTuning, herdTuning, journeyTuning as J, skyLimits, spotTuning, timeTuning } from '../config/tuning.ts'
import { saveGame, useGame } from '../state/store.ts'
import { attitude, idleControls, makeCraft, stepFlight } from './flight.ts'
import { backHeight, padU, padZ, skinDistance, swim } from './giantShape.ts'
import { entryById, goals } from './guide.ts'
import { canGift, canRest, endNight, gift, goalId, rest, stepJourney } from './journey.ts'
import { capacity, spill, stepLight, type Drop } from './light.ts'
import { rng } from './noise.ts'
import { stepDeep } from './life/deep.ts'
import { stepDrifters } from './life/drifters.ts'
import { stepFloaters, tenderSize, tenderSpot } from './life/floaters.ts'
import { skimmerSpot, stepGiants } from './life/giants.ts'
import { stepHunters } from './life/hunters.ts'
import { stepNets } from './life/nets.ts'
import { stepEvents } from './life/events.ts'
import { stepVeils } from './life/veils.ts'
import { chance, dayParts, spark, sparks, stepSparks } from './life/world.ts'
import { modsFor } from './upgrades.ts'
import { advanceTime, canyonOpen, cloudAt, layerAt, liftAt, spotDistance } from './sky.ts'

export type Giant = {
  name: string
  /** The one the Hunters are feeding: hangs in their den, not yet a Giant and never counted as one. */
  still?: boolean
  pos: Vector3; quat: Quaternion; vel: Vector3; scale: number; roll: number; yaw: number
  /** 0 alarmed, 1 calm. */
  mood: number; eye: number; glow: number
  /** What she makes of you, kept between flights: 0 keeps away, 1 slows down so you can land. */
  trust: number
  /** Seconds since she last began to sing. */
  sang: number; phase: number; awake: boolean; look: Vector3; base: number
  /** Circles the middle of the Red Spot this far out. 0 while still on the way there. */
  orbit: number
  doing: 'travel' | 'feed' | 'guard' | 'sleep' | 'mourn' | 'fall'
  /** Fear passed on by the flock on her back: 0 to 1. */
  fear: number
  /** Turning right over to scratch: what is left of the turn, radians. */
  spin: number
  /** Skimmers: thrown up in alarm, asleep on her back, flying with you, gathered at sunset. 0 to 1 each. */
  burst: number; settle: number; join: number; gather: number
  /** Not in the sky at all, until the day one of them falls. */
  absent: boolean
}
export type Act = 'home' | 'tag' | 'sleep' | 'steal' | 'surf' | 'flee' | 'hide' | 'lost' | 'join' | 'dare' | 'caught' | 'stuck'
export type Drifter = {
  pos: Vector3; vel: Vector3; size: number; phase: number; slot: Vector3; bored: number; joined: number; home: number; glow: number
  /** Turning over to copy a trick: 0 to 1, below 0 while waiting for its go. */
  flip: number
  alive: boolean; act: Act; until: number; buddy: number
  /** How well it knows you, 0 to 1, and whether it has learned your trick. */
  friend: number; knows: boolean
  /** Grown: a newborn starts small. */
  grown: number
}
export type Hunter = { pos: Vector3; vel: Vector3; quat: Quaternion; phase: number; slot: Vector3; beat: number; carry: number }
/** The great balloons. `r` is half her width. */
export type Floater = {
  pos: Vector3; r: number; phase: number; yaw: number; base: number
  /** Tentacles: 0 curled up and full, 1 spread wide to feed. */
  spread: number
  /** Where they stretch to, in the world, and how hard. */
  reach: Vector3; pull: number
  /** Seconds since something bounced on her. */
  rung: number
  startled: number
  /** Share of the tentacles let go in a fright. They grow back. */
  lost: number
  /** Opening along the ribs to let the young out: seconds since it began, or -1. */
  birth: number; young: number
  /** Tenders: gone home for the night, mobbing a Hunter, flying with you, warning you off. */
  home: number; mob: number; mobAt: Vector3; escort: number; swoop: number; dance: number
}
export type Lamp = { pos: Vector3; quat: Quaternion; phase: number; scale: number; glow: number; yaw: number; vel: Vector3; lit: number; dark: number }
/** A living curtain. `furl` is 1 when rolled up for the night. */
export type Veil = { pos: Vector3; yaw: number; long: number; tall: number; phase: number; furl: number; touchAt: Vector3; touched: number; side: number }
export type Hole = { x: number; y: number; r: number }
/** A Weavers' net. Holes are in metres from its middle, across and up. */
export type Net = {
  pos: Vector3; yaw: number; r: number; phase: number; furl: number; gaps: Hole[]; tears: Hole[]; side: number; captive: number
  /** The path you flew, woven in: points across the net, -1 to 1, and how much of it is done. */
  path: number[]; woven: number; passes: number
}
export type Hunt = 'rest' | 'climb' | 'stalk' | 'strike' | 'carry' | 'leave' | 'trail' | 'chase' | 'lead' | 'mourn'
export type Sound = 'call' | 'giant' | 'drifter' | 'thunder' | 'shutter' | 'bump' | 'found' | 'dock' | 'launch' | 'groan' | 'hunter' | 'fit' | 'flutter' | 'deep' | 'net' | 'veil' | 'lamp' | 'drum'
/** `size` is a Giant's scale. `answer` is the song she gives back to a call. */
export type SoundEvent = { kind: Sound; at?: Vector3; power?: number; size?: number; answer?: boolean }

const start = new Vector3(0, 900, 0)
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

function makeGiant(name: string, x: number, y: number, z: number, scale: number, phase: number): Giant {
  return {
    name, trust: 0.35, doing: 'travel', fear: 0, spin: 0, burst: 0, settle: 0, join: 0, gather: 0, absent: false,
    pos: V(x, y, z), quat: new Quaternion(), vel: V(0, 0, -herdTuning.speed), scale, roll: 0, yaw: 0,
    mood: 0.5, eye: 1, glow: 0.4, sang: 99, phase, awake: true, look: V(0, 0, -1), base: y, orbit: 0,
  }
}
function makeWorld() {
  const r = rng(5)
  const oldOne = makeGiant('Oona', -900, 700, -9000, 1, 0)
  /** Those already gathered in the Red Spot. */
  const gathered = [[0.4, 1700, 900, 1.35], [2.3, 2500, 1900, 0.8], [3.6, 1300, 2700, 0.6], [4.4, 2600, 300, 1.05], [5.6, 2100, 3400, 0.45]].map(([a, d, y, scale], i) => {
    const g = makeGiant(['Halla', 'Ido', 'Wren', 'Maren', 'Pim'][i], spotTuning.x + Math.cos(a) * d, y, spotTuning.z + Math.sin(a) * d, scale, 7 + i * 3)
    g.orbit = d
    g.yaw = -a
    return g
  })

  /** The oldest of all, who is only seen once: on her way down. */
  const elder = makeGiant('Asha', 0, -60000, 0, 1.45, 11)
  elder.absent = true

  const ember = makeGiant('Ember', 0, -2700, 0, J.stillScale, 5)
  ember.still = ember.absent = true
  const sim = {
    stage: V(0, 0, J.startZ), ember, resting: 0,
    craft: makeCraft(),
    light: { carried: useGame.getState().journey.carried, drops: [] as Drop[], pulse: 0, given: 0, flow: 0, rate: 0, source: '', day: 0, cx: 0, cz: 0 },
    controls: idleControls(),
    /** Where the view is turned from straight ahead, radians. */
    look: { yaw: 0, pitch: 0 },
    nose: false,
    tod: timeTuning.start,
    timeSpeed: 1,
    time: 0,
    speed: 150,
    giants: [oldOne, makeGiant('Brim', 2900, 1250, -11200, 0.72, 2), makeGiant('Tull', -4300, 300, -12300, 1.2, 4), makeGiant('Sorrel', 900, 1500, -14800, 0.5, 1), ...gathered, ember, elder] as Giant[],
    drifters: [] as Drifter[],
    floaters: [] as Floater[],
    hunters: [] as Hunter[],
    /** `prey` is a Drifter's place in the list, `herd` the Giant it was taken from or will be. `den` is where they rest. */
    hunt: { mode: 'rest' as Hunt, timer: 0, prey: -1, herd: 0, lunges: 0, held: 0, lucky: false, den: V(-2500, -2700, -9000), since: 200, faced: 0, hidden: 0, sprint: 0, safeUntil: 0, stole: false, breakHeight: -Infinity, dusk: false },
    veils: [] as Veil[],
    corridor: 0,
    nets: [] as Net[],
    storm: { power: 0, left: 0, next: 540 },
    /** Your landing light, and the rhythm of flashes the Lamps are listening to. */
    beam: { power: 0, presses: [] as number[], replay: [] as number[], from: 0 },
    city: { power: 0, left: 0, next: 60, x: 0, z: 0 },
    day: dayParts(timeTuning.start),
    /** Where you have been lately, newest last. Lost Drifters follow it at night, and Weavers copy it. */
    trail: [] as Vector3[],
    fall: { on: false, staged: false, next: 2600, t: 0 },
    lamps: [] as Lamp[],
    below: { pos: V(0, -13800, -4000), seen: 0, yaw: 1.1, risen: 0, answer: 0, dome: 0, domeLeft: 0, domeAt: V() },
    flash: { x: 0, y: -6000, z: 0, power: 0, next: 4, flicker: 0 },
    fade: 0,
    dying: 0,
    /** Docked to a giant: 0 flying, else how far settled. */
    dock: null as null | { giant: Giant; t: number; from: Vector3; fromQuat: Quaternion },
    renderScale: 1,
    shake: 0,
    wind: V(),
    rising: 0,
    nearest: { d: 1e9, giant: null as Giant | null },
    mods: modsFor({}),
    /** How far round the present roll and loop have gone, radians. */
    tricks: { roll: 0, loop: 0, rolls: 0, loops: 0 },
    timers: { teach: 0, dance: 0, crowd: 0, birth: 0, song: 60, spin: 260, lost: 90, formation: 0, ride: 0, wake: 0, lamp: 0, climbFrom: 0, column: 0, soar: 0, answer: 0 },
    answer: null as null | { at: number; who: 'giant' | 'drifter'; giant?: Giant },
    sounds: [] as SoundEvent[],
    rumble: { low: 0, high: 0 },
    afterRender: undefined as undefined | ((c: HTMLCanvasElement) => void),
  }

  const asleepYaw = 1.2
  oldOne.roll = Math.PI
  oldOne.yaw = asleepYaw
  oldOne.awake = false
  oldOne.eye = 0
  // The last few are not born yet.
  for (let i = 0; i < 30; i++) {
    sim.drifters.push({
      pos: V(400 + r() * 1200, 900 + r() * 500, -4500 - r() * 900), vel: V(0, 0, -60), size: 10 + r() * r() * 34, phase: r() * 10,
      slot: V((i % 2 ? 1 : -1) * (60 + (i % 8) * 18), -34 + r() * 30, -120 + r() * 130), bored: 0, joined: 0, home: i % 4, glow: 0.5, flip: 1,
      alive: i < 16, act: 'home', until: 0, buddy: -1, friend: 0, knows: false, grown: 1,
    })
  }
  for (const [x, y, z, size] of [
    [-1650, 1050, -3900, 720], [1500, 420, -2700, 470], [-4300, 750, -6600, 430], [2300, 1450, -7000, 400], [4300, 800, -6400, 520], [5200, 1100, -11500, 560], [-6900, 1000, -10500, 600],
    [-3000, 1500, -15500, 480], [7600, 900, -16500, 700], [-9500, 800, -5200, 540], [9300, 1200, -3800, 620], [-3600, 900, 3300, 560], [3400, 1200, 4600, 480], [900, 1700, -19500, 640],
  ]) sim.floaters.push({ pos: V(x, y, z), r: size, phase: r() * 60, yaw: r() * 6.28, base: y,
    spread: 0.5, reach: V(), pull: 0, rung: 99, startled: 0, lost: 0, birth: -1, young: 0, home: 0, mob: 0, mobAt: V(), escort: 0, swoop: 0, dance: -1 })
  for (let i = 0; i < 6; i++) sim.hunters.push({
    pos: V(-2500 + i * 120, -2700, -9000), vel: V(0, 0, -20), quat: new Quaternion(), phase: i * 2, beat: 0.3, carry: 0,
    slot: V((i % 2 ? 1 : -1) * (130 + 90 * (i >> 1)), i % 3 ? -14 : 26, -190 + 60 * (i >> 1)),
  })
  for (let i = 0; i < 7; i++) sim.lamps.push({ pos: V(0, -30000, 0), quat: new Quaternion(), phase: i * 2.1, scale: 0.1 + (i % 3) * 0.035, glow: 1, yaw: 0, vel: V(), lit: 0, dark: 0 })
  for (let i = 0; i < 8; i++) sim.veils.push({
    pos: V((r() - 0.5) * 26000, 3700 + r() * 2300, (r() - 0.5) * 26000), yaw: r() * 6.28, long: 1000 + r() * 1000, tall: 340 + r() * 320, phase: r() * 50, furl: 0, touchAt: V(), touched: 99, side: 0,
  })
  for (let i = 0; i < 5; i++) sim.nets.push({ pos: V(0, -30000, 0), yaw: 0, r: 200, phase: i * 3.7, furl: 0, gaps: [], tears: [], side: 0, captive: -1, path: [], woven: 0, passes: 0 })

  sim.craft.pos.copy(start)
  return sim
}
export const sim = makeWorld()
export type Sim = typeof sim

export function leadGiant() {
  const { giants } = useGame.getState().journey
  return sim.giants.find(g => !g.absent && !g.still && giants[g.name]) ?? sim.giants[0]
}

export const play = (kind: Sound, at?: Vector3, power?: number) => sim.sounds.push({ kind, at: at?.clone(), power })
export const sing = (g: Giant, power = 1, answer = false) => sim.sounds.push({ kind: 'giant', at: g.pos.clone(), size: g.scale, power, answer })

export function discover(id: string) {
  const g = useGame.getState()
  if (g.screen === 'title' || g.found.includes(id)) return false
  const e = entryById(id)
  if (!e) return false
  g.set({ found: [...g.found, id] })
  g.toast({ title: e.title, page: true })
  play('found')
  return true
}
export function reach(id: string) {
  const g = useGame.getState()
  if (g.screen === 'fly' && goalId() === id) g.set({ goal: Math.min(goals.length - 1, g.goal + 1) })
}

const tmp = V(), tmp2 = V(), q = new Quaternion()
/** World place of a point in a giant's own frame. */
export const fromGiant = (g: Giant, x: number, y: number, z: number, to = V()) => to.set(x, y, z).multiplyScalar(g.scale).applyQuaternion(g.quat).add(g.pos)
export const toGiant = (g: Giant, p: Vector3, to: Vector3) => to.copy(p).sub(g.pos).applyQuaternion(q.copy(g.quat).invert()).divideScalar(g.scale)
export const padSpot = (g: Giant, to = V()) => fromGiant(g, 0, backHeight(padU) + swim(padZ, sim.time + g.phase) + 5 / g.scale, padZ, to)

/** Counts full rolls and loops. Drifters nearby copy them. */
function stepTricks(dt: number) {
  const { craft, tricks } = sim
  tricks.roll = Math.abs(craft.rates.z) > 1 ? tricks.roll + craft.rates.z * dt : 0
  tricks.loop = Math.abs(craft.rates.x) > 0.5 ? tricks.loop + craft.rates.x * dt : 0
  const rolled = Math.abs(tricks.roll) > Math.PI * 1.9, looped = Math.abs(tricks.loop) > Math.PI * 1.9
  if (!rolled && !looped) return
  if (rolled) { tricks.roll = 0; tricks.rolls++ } else { tricks.loop = 0; tricks.loops++ }
  if ((rolled ? tricks.rolls : tricks.loops) === 1) useGame.getState().toast({ title: rolled ? 'Barrel roll' : 'Loop' })
  sim.rumble.low = Math.max(sim.rumble.low, 0.5)
  let seen = 0
  for (const d of sim.drifters) if (d.alive && d.flip >= 1 && d.act !== 'caught' && d.act !== 'stuck' && d.pos.distanceTo(craft.pos) < 800) { d.flip = -0.25 - 0.12 * seen++; d.knows = true; d.friend = Math.min(1, d.friend + 0.1) }
  if (seen) { discover('drifter.trick'); sim.answer ??= { at: sim.time + 0.5, who: 'drifter' } }
}

function moods() {
  const giant = sim.dock?.giant ?? sim.nearest.giant, d = sim.dock ? 0 : sim.nearest.d
  if (!giant || d > 2200 || !giant.awake) return { mood: null, moodWord: '', who: '' }
  return { mood: giant.mood, moodWord: giant.mood > 0.62 ? 'Calm' : giant.mood > 0.3 ? 'Wary' : 'Alarmed', who: giant.name }
}

export function canLand() {
  const g = sim.nearest.giant
  if (sim.dock || !g || g.absent || g.still || !g.awake || g.roll > 0 || g.spin > 0 || g.doing === 'fall' || g.mood < 0.35) return false
  return sim.craft.pos.distanceTo(padSpot(g, tmp2)) < 330 && sim.speed < 270
}
export function landOrLaunch() {
  if (sim.resting) return
  const { craft } = sim
  if (sim.dock) {
    if (sim.dock.t < 1) return
    const g = sim.dock.giant
    sim.dock = null
    craft.quat.copy(g.quat)
    tmp.set(0, 0.32, -1).applyQuaternion(g.quat).normalize()
    craft.vel.copy(tmp).multiplyScalar(185)
    craft.pos.addScaledVector(tmp, 6)
    checkpoint()
    play('launch')
    sim.rumble.low = 0.7
    return
  }
  if (!canLand()) return
  sim.dock = { giant: sim.nearest.giant!, t: 0, from: craft.pos.clone(), fromQuat: craft.quat.clone() }
  play('dock')
}
export function call() {
  if (sim.resting || useGame.getState().screen !== 'fly') return
  if (canRest()) return rest()
  if (canGift()) return gift()
  const { craft } = sim
  play('call')
  // Down here nothing listens, but the light on the nose carries.
  if (craft.pos.y < -3800) { sim.beam.power = 1; sim.beam.presses.push(sim.time) }
  const g = sim.nearest.giant
  if (g && !g.still && !g.absent && g.awake && sim.nearest.d < 1300 * sim.mods.voice) {
    sim.answer = { at: sim.time + 1.7, who: 'giant', giant: g }
  } else if (sim.drifters.some((d) => d.alive && d.pos.distanceTo(craft.pos) < 900 * sim.mods.voice)) sim.answer = { at: sim.time + 0.9, who: 'drifter' }
}

const ndc = V(), spotAt = V()
/** What a picture taken now would show, best subject first. */
export function subjects(cam: PerspectiveCamera) {
  const list: { id: string; name: string; share: number }[] = []
  const look = (p: Vector3, size: number, id: string, name: string) => {
    const dist = p.distanceTo(cam.position)
    ndc.copy(p).project(cam)
    const share = size / (dist * Math.tan((cam.fov * Math.PI) / 360) * 2)
    const slack = Math.min(1.5, 0.75 + share * 0.5)
    if (ndc.z < 1 && Math.abs(ndc.x) < slack && Math.abs(ndc.y) < slack) list.push({ id, name, share: Math.min(1.5, share) })
  }
  for (const g of sim.giants) if (g.awake && !g.absent && !g.still) for (const z of [-900, 0, 700]) look(fromGiant(g, 0, 0, z), 1100 * g.scale, 'giant', 'Giant')
  for (const f of sim.floaters) look(f.pos, f.r * 2, 'floater', 'Floater')
  for (const d of sim.drifters) if (d.alive) look(d.pos, d.size * 2.4, 'drifter', 'Drifter')
  for (const h of sim.hunters) look(h.pos, 100, 'hunter', 'Hunter')
  for (const l of sim.lamps) look(l.pos, 1500 * l.scale, 'lamp', 'Lamp')
  for (const w of sim.veils) if (w.furl < 0.6) look(w.pos, w.tall * 1.3, 'veil', 'Veil')
  for (const n of sim.nets) if (n.furl < 0.5) look(n.pos, n.r * 1.6, 'weaver', 'Weaver')
  for (const f of sim.floaters) if (f.pos.distanceTo(cam.position) < 3500) for (let i = 0; i < 18; i++) look(tenderSpot(f, i, spotAt), tenderSize(i) * 2, 'tender', 'Tender')
  for (const g of sim.giants) if (!g.absent && !g.still && g.pos.distanceTo(cam.position) < 5000) for (let i = 0; i < 7; i++) look(skimmerSpot(g, i, spotAt), 170 * g.scale, 'skimmer', 'Skimmer')
  return list.sort((a, b) => b.share - a.share)
}
export function photographed(cam: PerspectiveCamera) {
  const best = subjects(cam)
  const good = best.filter((s) => s.share > (s.id === 'giant' || s.id === 'floater' || s.id === 'veil' || s.id === 'weaver' ? 0.22 : s.id === 'tender' ? 0.035 : 0.07))
  for (const id of new Set(good.map((s) => s.id))) discover(`${id}.portrait`)
  if (good.some((s) => s.id === 'giant')) reach('photo')
  else if (best.length && !good.length) useGame.getState().toast({ title: 'Too far away' })
  return good[0]?.name ?? layerAt(sim.craft.pos.y).name
}

function recover() {
  const { craft } = sim
  const g = leadGiant()
  craft.hull = 1; craft.heat = 0; craft.overheated = false; craft.fold = 0
  craft.pos.copy(g.awake ? fromGiant(g, 700, 700, 900) : start)
  craft.quat.identity()
  craft.vel.set(0, 0, -170)
  useGame.getState().toast({ title: 'Aircraft lost' })
}

const openingEnd = goals.findIndex(g => g.id === 'journey')
let left = 0, hudAt = 0
export function stepSim(frame: number) {
  const g = useGame.getState()
  const dt = Math.min(frame, 0.1)
  const flying = g.screen === 'fly'
  const { craft } = sim
  if (sim.resting > 0) {
    if (flying) {
      sim.resting = Math.max(0, sim.resting - dt)
      sim.fade = Math.min(sim.fade, sim.resting / J.fade)
      if (!sim.resting) endNight()
    }
    return
  }
  sim.fade += ((sim.dying > 0 ? 0 : 1) - sim.fade) * (1 - Math.exp(-dt * (sim.dying > 0 ? 4 : 1.6)))
  if (g.screen === 'pause' || g.screen === 'guide' || g.screen === 'dawn' || g.screen === 'end') return
  sim.time += dt
  const before = sim.tod
  sim.tod = advanceTime(before, dt * sim.timeSpeed)
  // Only a crossing made by this tick counts. The menu may move the sun either way.
  if (flying && before < J.night && (sim.tod >= J.night || sim.tod < before) && goalId() === 'journey' && g.journey.day < J.days) {
    sim.resting = J.fade
    return
  }
  if (g.journey.day === J.days && sim.tod < before) sim.timers.birth = 0
  if (g.goal < openingEnd && before <= J.dusk && sim.tod >= J.dusk) sim.tod = J.dusk

  sim.wind.set(0, 0, 0)
  sim.rising = liftAt(craft.pos.x, craft.pos.y, craft.pos.z)
  sim.wind.y = sim.rising
  const rough = cloudAt(craft.pos.x, craft.pos.y, craft.pos.z) + (craft.pos.y < -5000 ? 0.7 : 0)
  const t = sim.time
  sim.wind.x += Math.sin(t * 1.7) * rough * 9
  sim.wind.y += Math.sin(t * 2.3 + 1) * rough * 11
  const sd = spotDistance(craft.pos.x, craft.pos.z)
  if (sd < spotTuning.edge && craft.pos.y < spotTuning.top + 900) {
    // The storm carries you round with it, and lifts you up the inside of its wall.
    const k = Math.exp(-(((sd - spotTuning.crest) / 1900) ** 2))
    sim.wind.x -= ((craft.pos.z - spotTuning.z) / (sd || 1)) * k * spotTuning.wind
    sim.wind.z += ((craft.pos.x - spotTuning.x) / (sd || 1)) * k * spotTuning.wind
    sim.wind.y += k * spotTuning.lift
    if (flying && sd < spotTuning.eye && craft.pos.y > -2500) { if (discover('spot.eye')) sim.giants.forEach((o, i) => { if (o.orbit) o.sang = -1 - (i % 5) * 0.8 }); reach('spot') }
  }
  sim.day = dayParts(sim.tod)
  stepEvents(dt)
  stepGiants(dt)

  if (sim.dock) {
    const k = sim.dock
    k.t = Math.min(1, k.t + dt / 2.8)
    const s = k.t * k.t * (3 - 2 * k.t)
    padSpot(k.giant, tmp)
    k.from.addScaledVector(k.giant.vel, dt)
    craft.pos.lerpVectors(k.from, tmp, s)
    craft.pos.y += Math.sin(k.t * Math.PI) * 14
    craft.quat.slerpQuaternions(k.fromQuat, k.giant.quat, s)
    craft.vel.copy(k.giant.vel)
    craft.fold += (0 - craft.fold) * dt * 3
    craft.heat = Math.max(0, craft.heat - dt * 0.2)
    craft.hull = Math.min(1, craft.hull + dt * 0.15)
    craft.thrust = 0; craft.boosting = false; craft.overheated = false
    k.giant.mood = Math.min(1, k.giant.mood + dt * 0.02)
    k.giant.trust = Math.min(1, k.giant.trust + dt * 0.004)
    if (k.t === 1) { discover('giant.land'); reach('land') }
    left = 0
  } else {
    sim.controls.assist = g.assist
    sim.mods = modsFor(g.fitted)
    left += dt
    const u = flying ? sim.controls : demo()
    while (left >= flightTuning.step) {
      stepFlight(craft, u, sim.wind, flightTuning.step, g.sandbox, sim.mods)
      left -= flightTuning.step
    }
  }
  sim.speed = craft.vel.length()
  if (flying && !sim.dock) stepTricks(dt)
  stepDrifters(dt)
  stepFloaters(dt)
  if (flying) stepLight(dt)
  stepHunters(dt)
  stepVeils(dt)
  stepNets(dt)
  stepDeep(dt)
  stepSparks(dt, sim.time)
  if (flying && !sim.dock) { stepTrail(); stepWake(dt) }

  if (sim.answer && sim.time > sim.answer.at) {
    const a = sim.answer
    sim.answer = null
    if (a.who === 'giant' && a.giant) {
      a.giant.sang = 0
      a.giant.mood = Math.min(1, a.giant.mood + herdTuning.callCalm * sim.mods.voice)
      a.giant.trust = Math.min(1, a.giant.trust + 0.03)
      sing(a.giant, 1, true)
      sim.rumble.low = 0.8
      sim.giants.forEach((o, i) => { if (o !== a.giant && o.awake && !o.absent && !o.still && o.doing !== 'fall') o.sang = -1.5 - i })
      discover('giant.song')
      reach('call')
      if (a.giant.orbit && spotDistance(craft.pos.x, craft.pos.z) < spotTuning.eye + 600) { discover('spot.chorus'); reach('chorus') }
    } else { play('drifter'); discover('drifter.song') }
  }
  if (flying) {
    if (sim.rising > 18) {
      sim.timers.column += dt
      if (sim.timers.climbFrom === 0 || craft.boosting) sim.timers.climbFrom = craft.pos.y
      if (sim.timers.column > 1.5) discover('mote.sample')
      if (sim.timers.column > 3) reach('column')
      if (craft.pos.y - sim.timers.climbFrom > 1000) discover('mote.ride')
    } else if (sim.rising < 5) { sim.timers.column = Math.max(0, sim.timers.column - dt); sim.timers.climbFrom = 0 }
    if (craft.fold > 0.8 && sim.speed > 300) { reach('dive'); sim.timers.soar = craft.pos.y }
    if (craft.fold < 0.3 && craft.pos.y > sim.timers.soar + 260 && craft.vel.y > 5) reach('soar')
    if (goalId() === 'find' && sim.giants[0].roll === 0) reach('find')
    if (craft.hull <= 0 && sim.dying === 0) { spill(1, craft.pos); sim.dying = 1.6; play('bump', undefined, 1) }
  }
  if (sim.dying > 0) { sim.dying -= dt; if (sim.dying <= 0) { sim.dying = 0; recover() } }
  sim.shake = Math.max(0, sim.shake - dt * 1.4)
  if (craft.load > 1.02 && !sim.dock) sim.rumble.high = Math.max(sim.rumble.high, 0.25)
  if (craft.boosting) sim.rumble.low = Math.max(sim.rumble.low, 0.22)

  if (flying) {
    stepJourney(dt)
    const saved = useGame.getState().journey.resume
    if (sim.time >= saveAt || saved?.hunted !== sim.hunt.dusk || saved?.birth !== !!sim.timers.birth) checkpoint()
  }
  hudAt -= dt
  if (hudAt <= 0) {
    hudAt = 0.1
    g.set({
      hud: {
        light: sim.light.carried, capacity: capacity(), day: useGame.getState().journey.day, canRest: canRest(), canGift: canGift(), hunted: sim.hunt.mode === 'chase' || sim.hunt.mode === 'trail',
        speed: Math.round(sim.speed), height: Math.round(craft.pos.y / 10) * 10, layer: layerAt(craft.pos.y).name, heat: craft.heat, hull: craft.hull,
        overheated: craft.overheated, stall: craft.load > 1.05 && sim.speed < 105 && !sim.dock, ...moods(), canLand: canLand(), crushing: craft.pos.y < sim.mods.crush && !g.sandbox, docked: !!sim.dock && sim.dock.t === 1, rising: sim.rising,
      },
    })
  }
}

/** Remembers the way you came, a point every 60 m. */
function stepTrail() {
  const { trail, craft } = sim, last = trail[trail.length - 1]
  if (last && last.distanceTo(craft.pos) < 60) return
  trail.push(craft.pos.clone())
  if (trail.length > 90) trail.shift()
}

/** Loose Motes light up where you have been, and rising columns curl round your wingtips. */
function stepWake(dt: number) {
  const { craft, day } = sim
  if (craft.pos.y > 3600 || craft.pos.y < -3600) return
  const night = day.night > 0.3, thick = sim.rising > 14
  if ((!night && !thick) || chance() > dt * 26) return
  for (const side of [-1, 1]) spark(thick ? 'gold' : 'teal', tmp.set(side * 6, 0, 3).applyQuaternion(craft.quat).add(craft.pos), 1.5, { life: 15, size: 2.6, kick: 2.5, vel: tmp2.set(side * 5, 0, 0).applyQuaternion(craft.quat) })
}

const easy = idleControls()
/** Behind the title screen the aircraft flies itself. */
function demo() {
  easy.roll = Math.sin(sim.time * 0.23) * 0.4
  easy.pitch = (900 - sim.craft.pos.y) * 0.0006 - attitude(sim.craft.quat).pitch * 0.6
  return easy
}

export function goTo(place: 'herd' | 'spot' | 'haze' | 'brown' | 'storm' | 'dark', travelling = false) {
  if (!travelling) spill(1, sim.craft.pos)
  const { craft } = sim
  sim.dock = null
  craft.heat = 0; craft.hull = 1; craft.quat.identity(); craft.vel.set(0, 0, -160)
  const g = leadGiant()
  if (place === 'haze') for (const w of sim.veils) { w.pos.x = craft.pos.x + (w.phase - 25) * 220; w.pos.z = craft.pos.z - 900 - w.phase * 120 }
  if (place === 'herd') craft.pos.copy(g.pos).add(tmp.set(900, 450, 2300))
  else if (place === 'spot') craft.pos.set(spotTuning.x, 2600, spotTuning.z + 15000)
  else craft.pos.y = { haze: 4600, brown: -2700, storm: -5800, dark: -8300 }[place]
  sim.trail.length = 0
}

const homes = sim.giants.map(g => g.pos.clone())
/** Lay out the same formation on loading and on waking. Local life travels with it. */
export function placeStage(loading = false) {
  const { journey, goal, trust } = useGame.getState()
  const { stage, hunt, ember, craft } = sim
  if (loading) {
    for (const g of sim.giants) g.trust = trust[g.name] ?? g.trust
    sim.drifters.forEach((d, i) => { d.alive = i < journey.young })
    if (goal < openingEnd) return
  }
  const f = (journey.day - 1) / (J.days - 1)
  const previous = stage.clone()
  stage.set(spotTuning.x * f, 0, J.startZ + (spotTuning.z + J.outside - J.startZ) * f)
  const shift = stage.clone().sub(previous)
  for (const group of [sim.floaters, sim.drifters, sim.veils, sim.nets, sim.lamps]) for (const o of group) o.pos.add(shift)
  sim.below.pos.add(shift)
  sim.below.domeAt.add(shift)
  sim.city.x += shift.x
  sim.city.z += shift.z
  if (sim.fall.on) sim.giants[sim.giants.length - 1].pos.add(shift)
  for (const floater of sim.floaters) { floater.reach.add(shift); floater.mobAt.add(shift) }
  hunt.den.set(stage.x - 2500, -2700, stage.z)
  for (let i = 0; i < 20 && !canyonOpen(hunt.den.x, hunt.den.y, hunt.den.z); i++) hunt.den.x += 300
  Object.assign(hunt, { mode: journey.changing.state === 'gone' ? 'mourn' : 'rest', prey: -1, timer: 0, safeUntil: 0, stole: false, breakHeight: -Infinity, dusk: false })
  sim.hunters.forEach((h, i) => { h.pos.copy(hunt.den).x += i * 120; h.carry = 0 })
  ember.still = journey.changing.state !== 'ember'
  ember.absent = journey.day < J.changingDay || journey.changing.state === 'gone'
  ember.scale = ember.still ? J.stillScale : J.emberScale
  ember.pos.copy(hunt.den)
  ember.vel.setScalar(0)
  ember.glow = 0.06 + journey.changing.given / J.ember * 0.4
  ember.eye = ember.still ? 0.2 : 1
  sim.giants.forEach((g, i) => {
    const home = journey.giants[g.name]
    if (!home) return
    g.absent = home.left
    if (g === ember) { g.pos.copy(stage).add(tmp.set(-2200, 1550, -3400)); g.base = g.pos.y }
    else g.pos.copy(homes[i]).add(tmp.set(stage.x, 0, stage.z - J.startZ))
    if (home.faltering) g.pos.z += J.lag
    g.awake = true
    g.eye = 1
    g.glow = home.light / J.maxLight
    g.spin = g.roll = g.yaw = g.orbit = g.fear = g.burst = g.settle = 0
    g.quat.identity()
    g.vel.set(0, 0, -herdTuning.speed)
    g.doing = 'travel'
  })
  const herd = sim.giants.filter(g => journey.giants[g.name] && !g.absent)
  hunt.herd = sim.giants.indexOf(herd[0])
  sim.drifters.forEach((d, i) => {
    if (d.act === 'caught') d.alive = false
    if (!d.alive) return
    if (sim.giants[d.home].absent || sim.giants[d.home].still) d.home = sim.giants.indexOf(herd[i % herd.length])
    if (d.act !== 'stuck') { d.act = 'home'; d.joined = d.until = 0 }
  })
  const dock = sim.dock
  if (dock && dock.t === 1) {
    if (dock.giant.absent) dock.giant = herd.reduce((a, b) => a.pos.distanceToSquared(dock.giant.pos) < b.pos.distanceToSquared(dock.giant.pos) ? a : b)
    padSpot(dock.giant, craft.pos)
    craft.quat.copy(dock.giant.quat)
    craft.vel.copy(dock.giant.vel)
    craft.hull = 1
    craft.heat = 0
  } else {
    sim.dock = null
    sim.craft = makeCraft()
    goTo('herd', true)
  }
  sim.speed = sim.craft.vel.length()
  sim.mods = modsFor(useGame.getState().fitted)
  sim.nearest.giant = null
  sim.nearest.d = Infinity
  sim.trail.length = sim.sounds.length = 0
  sim.answer = null
  sim.dying = sim.shake = sim.timers.birth = 0
  sim.light.flow = sim.light.rate = sim.light.given = sim.light.pulse = 0
  sim.light.day = 0
  sim.tod = J.dawn
  sim.day = dayParts(sim.tod)
  left = hudAt = 0
}

function resumeFlight() {
  const { journey, goal, set } = useGame.getState()
  const { craft } = sim
  if (goal > goals.findIndex(g => g.id === 'find')) {
    Object.assign(sim.giants[0], { awake: true, roll: 0, eye: 1 })
  }
  const r = journey.resume
  if (r === undefined) return
  if (r && Number.isFinite(r.tod) && r.tod >= 0 && r.tod < 1) {
    sim.tod = r.tod
    sim.day = dayParts(r.tod)
    sim.timers.birth = Number(r.birth === true)
    sim.hunt.dusk = r.hunted === true
    if (r.parked !== undefined) {
      const g = sim.giants.find(o => o.name === r.parked && !o.absent && !o.still && o.awake)
      if (g) {
        padSpot(g, craft.pos)
        craft.quat.copy(g.quat)
        craft.vel.copy(g.vel)
        sim.speed = craft.vel.length()
        sim.dock = { giant: g, t: 1, from: craft.pos.clone(), fromQuat: craft.quat.clone() }
        return
      }
    } else if ([r.x, r.y, r.z, r.heading].every(Number.isFinite) && Math.max(Math.abs(r.x), Math.abs(r.z)) < 1e8
      && r.y >= skyLimits.floor && r.y <= skyLimits.ceiling && canyonOpen(r.x, r.y, r.z)) {
      craft.pos.set(r.x, r.y, r.z)
      const inside = sim.giants.some(g => {
        if (g.absent || g.still) return false
        const p = toGiant(g, craft.pos, tmp)
        return skinDistance(p.x, p.y, p.z, sim.time + g.phase) < 0
      })
      if (!inside) {
        craft.quat.setFromAxisAngle(tmp.set(0, 1, 0), -r.heading)
        sim.speed = flightTuning.cruiseSpeed
        craft.vel.set(0, 0, -sim.speed).applyQuaternion(craft.quat)
        return
      }
    }
  }
  goTo('herd', true)
  sim.light.carried = 0
  const { x, y, z } = craft.pos
  const resume = { x, y, z, heading: 0, tod: sim.tod, hunted: sim.hunt.dusk, birth: !!sim.timers.birth }
  set({ journey: { ...journey, carried: 0, resume } })
}

let saveAt = 4
export function resetWorld() {
  Object.assign(sim, makeWorld())
  sparks.life.fill(0)
  sparks.look.fill(0)
  sparks.next = left = hudAt = 0
  saveAt = 4
  placeStage(true)
  resumeFlight()
}
placeStage(true)
resumeFlight()

export function checkpoint() {
  const state = useGame.getState()
  if (state.screen === 'title') return
  const { craft, dock, tod, hunt, timers } = sim
  const { x, y, z } = craft.pos
  const resume = { x, y, z, heading: attitude(craft.quat).heading, tod, hunted: hunt.dusk, birth: !!timers.birth, parked: dock?.t === 1 ? dock.giant.name : undefined }
  saveAt = sim.time + 4
  state.set({ journey: { ...state.journey, resume } })
  saveGame(useGame.getState())
}

useGame.subscribe((s, was) => {
  if (was.screen === 'title' && s.screen === 'fly' && s.journey === was.journey) {
    resetWorld()
    checkpoint()
    return
  }
  // Loading, restarting and changing stage replace the world before saving it.
  if (s.screen === 'title' || s.journey.resume !== was.journey.resume || (s.screen === 'dawn' && was.screen !== 'dawn')
    || (s.goal === 0 && s.journey !== was.journey && s.fitted !== was.fitted)) return
  if (s.screen !== was.screen || s.quality !== was.quality || s.invert !== was.invert || s.volume !== was.volume || s.music !== was.music
    || s.assist !== was.assist || s.sandbox !== was.sandbox || s.rumble !== was.rumble || s.fitted !== was.fitted || s.goal !== was.goal) {
    checkpoint()
  } else if (s.journey !== was.journey || s.found !== was.found || s.trust !== was.trust || s.friends !== was.friends) {
    if (s.journey.broughtToday !== was.journey.broughtToday || s.found !== was.found || s.trust !== was.trust || s.friends !== was.friends) {
      saveAt = Math.min(saveAt, sim.time + 1)
    } else checkpoint()
  }
})
