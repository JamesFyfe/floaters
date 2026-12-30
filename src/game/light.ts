import { Vector3 } from 'three'
import { journeyTuning as J, lightTuning as L } from '../config/tuning.ts'
import { useGame, type Journey } from '../state/store.ts'
import { goals } from './guide.ts'
import { spark } from './life/world.ts'
import { rng } from './noise.ts'
import { checkpoint, reach, sim, sing } from './sim.ts'
import { canyonOpen } from './sky.ts'

export type Drop = { pos: Vector3; value: number; taken: boolean; id: string; band: number }
export const maxDrops = (2 * L.radius + 1) ** 2 * L.bands.length * L.maxDrops + L.fallLines * L.maxDrops
export const capacity = () => L.capacities[useGame.getState().fitted.lantern ?? 0]
export const glowOf = () => Math.min(L.maxGlow, sim.light.carried / L.capacities[0])

const hints = {
  drop: 'Deeper light is brighter',
  motes: 'Motes give a little light',
  lamps: 'Lamps give light for their rhythm',
  net: 'Gaps in nets shake light loose',
  captive: 'Freed Drifters share their light',
  veil: 'Veils give light by day',
  fall: 'Her light is yours to carry',
}
type Source = keyof typeof hints
const gather = goals.findIndex(g => g.id === 'gather')
const fallen: Drop[] = []
const elderAt = new Vector3()
let falling = false, motes = 0

// The elder vanishes as she breaks up. Keep her last position and lay short,
// flyable paths through the rising sparks, even across a cell boundary.
function stepFall() {
  const elder = sim.giants[sim.giants.length - 1]
  if (sim.fall.on) {
    elderAt.copy(elder.pos)
    falling = !sim.fall.staged
  } else if (falling) {
    falling = false
    if (!elder.absent) return
    sim.light.drops.length -= fallen.length
    fallen.length = 0
    for (let j = 0; j < L.fallLines; j++) {
      const angle = j * 2 * Math.PI / L.fallLines
      for (let attempt = 0; attempt < L.fallAttempts; attempt++) {
        const a = angle + attempt * 2.4
        const y = elderAt.y + j * L.fallRise / L.fallLines
        const start = fallen.length
        for (let i = 0; i < L.maxDrops; i++) {
          const r = L.fallSpread * attempt / L.fallAttempts + i * L.fallSpacing
          const pos = new Vector3(elderAt.x + Math.sin(a) * r, y, elderAt.z + Math.cos(a) * r)
          if (!canyonOpen(pos.x, pos.y, pos.z)) break
          fallen.push({ pos, value: L.dark, taken: false, id: '', band: -1 })
        }
        if (fallen.length === start + L.maxDrops) break
        fallen.length = start
      }
    }
    sim.light.drops.push(...fallen)
  }
}

function line(drops: Drop[], taken: Set<string>, day: number, x: number, z: number, band: number) {
  const random = rng(x * 73856093 ^ z * 19349663 ^ day * 83492791 ^ band * 1013)
  if (!band && random() > L.brownChance) return
  const [low, high] = L.bands[band]
  const min = band === 1 ? L.upperMin : L.minDrops
  const n = min + Math.floor(random() * (1 + L.maxDrops - min))
  const start = drops.length
  for (let attempt = 0; attempt < L.attempts; attempt++) {
    let px = (x + 0.2 + 0.6 * random()) * L.cell, pz = (z + 0.2 + 0.6 * random()) * L.cell
    const y = low + (high - low) * random(), bend = random() < 0.5 ? -L.bend : L.bend
    let angle = random() * Math.PI * 2
    const value = !band ? L.brown : band === 3 ? L.dark : Math.round(L.stormMin + (L.stormTop - y) / (L.stormTop - L.stormBase) * (L.stormMax - L.stormMin))
    for (let i = 0; i < n; i++) {
      if (!canyonOpen(px, y, pz)) break
      const id = `${day}/${x}/${z}/${band}/${i}`
      drops.push({ pos: new Vector3(px, y, pz), value, taken: taken.has(id), id, band })
      px += Math.sin(angle) * L.spacing
      pz -= Math.cos(angle) * L.spacing
      angle += bend
    }
    if (drops.length === start + n) break
    drops.length = start
  }
}

let distant: Vector3 | null = null
// Rebuild only on a cell crossing. A wall rejects the whole line, so there are no missing beats.
function populate(from: Vector3) {
  const { light } = sim, { journey } = useGame.getState()
  const cx = Math.floor(from.x / L.cell), cz = Math.floor(from.z / L.cell)
  if (light.cx === cx && light.cz === cz && light.day === journey.day) return
  if (light.day !== journey.day) {
    fallen.length = 0
    motes = 0
    falling = false
  }
  distant = null
  const taken = new Set(journey.taken)
  light.cx = cx
  light.cz = cz
  light.day = journey.day
  const drops = light.drops
  drops.length = 0
  for (let x = cx - L.radius; x <= cx + L.radius; x++) for (let z = cz - L.radius; z <= cz + L.radius; z++) {
    for (let band = 0; band < L.bands.length; band++) {
      line(drops, taken, journey.day, x, z, band)
    }
  }
  drops.push(...fallen)
}

/** Aim for the nearest untaken light on a line the original hull can reach. */
export function nearestString(from: Vector3) {
  populate(from)
  if (distant) return distant
  let best: Vector3 | null = null, distance = Infinity
  for (const d of sim.light.drops) {
    if (d.taken || d.band !== 1) continue
    const r = from.distanceToSquared(d.pos)
    if (r < distance) { best = d.pos; distance = r }
  }
  if (best) return best
  // Keep distant lines out of the renderer. Crossing a cell invalidates this waypoint.
  const { cx, cz, day } = sim.light
  const taken = new Set(useGame.getState().journey.taken), candidates: Drop[] = []
  for (let r = L.radius + 1; !candidates.length; r++) {
    for (let i = -r; i < r; i++) {
      line(candidates, taken, day, cx + i, cz - r, 1)
      line(candidates, taken, day, cx + r, cz + i, 1)
      line(candidates, taken, day, cx - i, cz + r, 1)
      line(candidates, taken, day, cx - r, cz - i, 1)
    }
    for (const d of candidates) {
      if (d.taken) continue
      const dist = from.distanceToSquared(d.pos)
      if (dist < distance) { distant = d.pos; distance = dist }
    }
    if (!distant) candidates.length = 0
  }
  return distant
}

export function gain(amount: number, at: Vector3, source: Source, id?: string) {
  const { light } = sim
  const { journey, set, goal, screen, toast } = useGame.getState()
  if (screen !== 'fly' || goal < gather || sim.dying || sim.craft.hull <= 0) return 0
  const limit = source === 'veil' ? L.veilLimit : source === 'motes' ? L.moteLimit : capacity()
  const gained = Math.min(Math.floor(amount), limit - light.carried)
  if (gained <= 0) return 0
  light.carried += gained
  light.source = source
  light.pulse = 1
  spark('gold', at, 8, { n: 12, kick: 14, life: 2 })
  const next: Journey = { ...journey, carried: light.carried }
  if (id) next.taken = [...journey.taken.slice(1 - L.maxTaken), id]
  if (!next.sources?.includes(source)) {
    next.sources = [...(next.sources ?? []), source]
    toast({ title: hints[source] })
  }
  set({ journey: next, goal: goal === gather ? goal + 1 : goal })
  return gained
}

const up = new Vector3(0, 65, 0)
export function spill(fraction: number, at: Vector3) {
  const { light } = sim, { sandbox, journey, set } = useGame.getState()
  if (sandbox || !light.carried || fraction <= 0) return 0
  const lost = Math.min(light.carried, Math.max(L.minimumLoss, Math.round(light.carried * fraction)))
  light.carried -= lost
  light.pulse = -1
  spark('gold', at, 12, { n: lost * 2, kick: 26, life: 5, vel: up })
  set({ journey: { ...journey, carried: light.carried } })
  return lost
}

export function give(dt: number, finish = false) {
  const { dock, light, craft } = sim, { journey, set } = useGame.getState()
  if (dock?.t !== 1 || !light.carried) return
  const g = dock.giant, home = journey.giants[g.name]
  if (!home || home.left || home.light >= J.maxLight) return
  if (!light.rate) {
    light.rate = Math.min(light.carried, J.maxLight - home.light) / L.giveSeconds
    g.sang = 0
    sing(g, 1, true)
  }
  light.flow = finish ? light.carried : light.flow + dt * light.rate
  const amount = Math.min(Math.floor(light.flow + 1e-8), light.carried, J.maxLight - home.light)
  if (!amount) return
  light.flow -= amount
  light.carried -= amount
  light.given += amount
  g.trust = Math.min(1, g.trust + amount * L.trust)
  spark('gold', craft.pos, 5, { n: amount * 2, life: 3, kick: 15 })
  const giants = { ...journey.giants, [g.name]: { ...home, light: home.light + amount } }
  set({ journey: { ...journey, giants, carried: light.carried, broughtToday: journey.broughtToday + amount } })
  reach('bring')
  if (!light.carried || giants[g.name].light === J.maxLight) {
    light.flow = light.rate = 0
    checkpoint()
  }
}

export function stepLight(dt: number) {
  const { craft, light, dock } = sim
  populate(craft.pos)
  stepFall()
  light.pulse = Math.sign(light.pulse) * Math.max(0, Math.abs(light.pulse) - dt * L.pulseDecay)
  if (dock) return give(dt)
  light.rate = light.flow = light.given = 0
  if (sim.dying || craft.hull <= 0 || useGame.getState().goal < gather) return
  if (sim.rising > L.moteLift && light.carried < L.moteLimit) {
    motes += dt * L.moteRate
    const whole = Math.floor(motes + 1e-8)
    if (whole) {
      motes -= whole
      gain(whole, craft.pos, 'motes')
    }
  }
  if (craft.pos.y > L.bands[0][1] + L.pickup || light.carried >= capacity()) return
  for (const d of light.drops) {
    if (d.taken || d.pos.distanceToSquared(craft.pos) > L.pickup ** 2) continue
    if (!gain(d.value, d.pos, d.band < 0 ? 'fall' : 'drop', d.id)) break
    d.taken = true
  }
}
