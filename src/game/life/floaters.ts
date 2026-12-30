import { Vector3 } from 'three'
import { spotTuning } from '../../config/tuning.ts'
import { attitude } from '../flight.ts'
import { rng } from '../noise.ts'
import { discover, play, sim, type Floater } from '../sim.ts'
import { spotDistance } from '../sky.ts'
import { born } from './drifters.ts'
import { chance, ease, eat, findFood, spark } from './world.ts'

/** Floaters are places. They hardly think, but whole neighbourhoods live on them, and the Tenders keep watch. */
const tmp = new Vector3(), at = new Vector3()

/** How much flatter than round a Floater's top is. The mesh has the same number. */
const flat = 0.78
export const tendersEach = 18
/** Three chance numbers and half a wingspan for each Tender. The drawing uses the same list. */
export const tenderSeeds = (() => { const r = rng(61); return Array.from({ length: tendersEach }, () => [r(), r(), r(), 15 + 15 * r()]) })()
export const tenderSize = (i: number) => tenderSeeds[i][3]
/** Where a Tender is when it is simply on its rounds. The shader has the same path. */
export function tenderSpot(f: Floater, i: number, to: Vector3) {
  const [a0, b, c] = tenderSeeds[i], t = sim.time + f.phase, g = a0 * 6.283
  const a = g + (b > 0.45 ? 1 : -1) * t * (26 / f.r) * (0.7 + 0.5 * c)
  let out = 1.22 + 0.85 * b + 0.16 * Math.sin(t * 0.11 + g * 3), y = -0.55 + 1.25 * c + 0.2 * Math.sin(t * 0.17 + g * 5)
  out += (0.5 + 0.28 * b - out) * f.home; y += (-1.0 - 0.75 * c - y) * f.home
  return to.set(Math.cos(a) * out, y, Math.sin(a) * out).multiplyScalar(f.r).add(f.pos)
}

/** Opens one along her ribs to let the young out. */
export function giveBirth(f: Floater, count = 6) { if (f.birth < 0) { f.birth = 0; f.young = count } }

export function stepFloaters(dt: number) {
  const { craft, time, day, timers } = sim
  if (timers.birth === 0 && day.dawn > 0.8 && sim.tod < 0.5) {
    timers.birth = 1
    const f = sim.floaters.reduce((b, o) => (o.pos.distanceTo(craft.pos) < b.pos.distanceTo(craft.pos) ? o : b))
    if (sim.drifters.filter((d) => !d.alive).length > 5) giveBirth(f)
  }
  timers.dance -= dt
  if (timers.dance <= 0) {
    timers.dance = 70 + chance() * 60
    const f = sim.floaters.find((o) => o.pos.distanceTo(craft.pos) < 4000 && o.mob < 0.1 && o.home < 0.3)
    if (f) f.dance = 0
  }
  for (const f of sim.floaters) {
    const food = f.spread > 0.2 ? findFood(f.pos.x, f.pos.z, time, 4200) : null
    f.pos.z -= 9 * dt
    f.pos.x += Math.sin(time * 0.02 + f.phase) * 3 * dt
    let full = day.night > 0.4 || sim.storm.power > 0.3
    if (food) {
      // They lean toward the thickest food and comb it.
      const dx = food.x - f.pos.x, dz = food.z - f.pos.z, d = Math.hypot(dx, dz) || 1
      if (d > f.r * 0.5) { f.pos.x += (dx / d) * 16 * dt; f.pos.z += (dz / d) * 16 * dt }
      if (d < f.r * 1.6) eat(food, time, dt * 0.004)
    } else if (day.height > 0.7) full = true
    f.spread = ease(f.spread, full || f.startled > 0.3 ? 0 : 0.55 + 0.45 * day.dawn, 0.12, dt)
    const high = f.base + 420 * Math.max(-0.7, day.height) + 520 * f.startled + 700 * sim.storm.power
    f.pos.y += Math.max(-26, Math.min(48, (high + Math.sin(time * 0.09 + f.phase) * 55 - f.pos.y) * 0.05)) * dt
    f.rung += dt
    if (f.startled > 0.95 && f.lost < 0.05) {
      // A fright: she lets go of some of what they grabbed, and goes up like a cork.
      f.lost = 0.35
      for (let i = 0; i < 14; i++) spark('ember', at.set(f.pos.x + (chance() - 0.5) * f.r, f.pos.y - f.r * (0.8 + chance() * 1.3), f.pos.z + (chance() - 0.5) * f.r), 60, { n: 9, life: 12, size: 8 })
      if (craft.pos.distanceTo(f.pos) < 4000) discover('floater.drop')
    }
    f.startled = Math.max(0, f.startled - dt * 0.022)
    f.lost = Math.max(0, f.lost - dt * 0.004)
    if (f.birth >= 0) {
      f.birth += dt
      if (f.birth > 9 && f.young > 0 && chance() < dt * 1.1) {
        f.young--
        const a = chance() * 6.28
        at.set(f.pos.x + Math.cos(a) * f.r * 0.8, f.pos.y + f.r * 0.45, f.pos.z + Math.sin(a) * f.r * 0.8)
        if (born(at) >= 0) {
          spark('gold', at, 30, { n: 45, life: 7, kick: 25 })
          play('drifter', at)
          if (craft.pos.distanceTo(f.pos) < 2600) discover('floater.birth')
        }
      }
      if (f.birth > 34) f.birth = -1
    }

    // Tenders.
    const near = craft.pos.distanceTo(f.pos), inside = near < f.r * 2.6 && !sim.dock
    f.home = ease(f.home, Math.max(day.night, sim.storm.power), 0.1, dt)
    f.mob = Math.max(0, f.mob - dt * 0.25)
    if (f.mob > 0.7 && near < 4000) discover('tender.mob')
    const nest = near < f.r * 1.9 && (sim.speed > 230 || craft.boosting)
    f.swoop = ease(f.swoop, nest && f.mob < 0.2 ? 1 : 0, nest ? 1.1 : 0.35, dt)
    f.escort = ease(f.escort, inside && !nest && sim.speed < 200 && f.mob < 0.2 && f.home < 0.6 ? 1 : 0, 0.4, dt)
    if (f.swoop > 0.8) discover('tender.warn')
    if (f.escort > 0.92) discover('tender.escort')
    if (f.dance >= 0) { f.dance += dt / 16; if (f.dance > 0.4 && near < 2600) discover('tender.dance'); if (f.dance > 1) f.dance = -1 }

    for (const g of sim.giants) {
      // Giants have the right of way.
      if (g.absent || g.still) continue
      const x = f.pos.x - g.pos.x, z = f.pos.z - g.pos.z, d = Math.hypot(x, z) || 1
      if (d < f.r + 1650 * g.scale) { f.pos.x += (x / d) * 45 * dt; f.pos.z += (z / d) * 45 * dt }
    }
    tmp.copy(craft.pos).sub(f.pos)
    const away = Math.hypot(tmp.x, tmp.z)
    if (away > 23000 || spotDistance(f.pos.x, f.pos.z) < spotTuning.edge + 900) {
      // Far behind now, so she turns up again somewhere ahead.
      const a = attitude(craft.quat).heading + (chance() - 0.5) * 2.6, d = 14000 + chance() * 6000
      f.pos.x = craft.pos.x + Math.sin(a) * d; f.pos.z = craft.pos.z - Math.cos(a) * d
      f.birth = -1; f.pull = 0
      continue
    }
    // Among the tentacles: the nearest ones feel for you.
    const down = -tmp.y / f.r, under = !sim.dock && away < f.r * 0.95 && down > 0.5 && down < 2.5
    f.pull = ease(f.pull, under ? 1 : 0, under ? 0.55 : 0.4, dt)
    if (under) {
      if (f.pull < 0.05) f.reach.copy(craft.pos)
      // Slowly. A quick pilot is always out of reach.
      f.reach.lerp(craft.pos, 1 - Math.exp(-dt * 0.8))
      if (f.pull > 0.8) discover('floater.reach')
      if (f.pull > 0.5 && f.reach.distanceTo(craft.pos) < 130) { craft.vel.multiplyScalar(Math.exp(-dt * 0.12)); sim.rumble.low = Math.max(sim.rumble.low, 0.12) }
      if (craft.boosting && sim.speed > 260) f.startled = Math.min(1, f.startled + dt * 0.6)
    }
    if (sim.dock || away > f.r * 1.2) continue
    tmp.y /= flat
    const l = tmp.length()
    if (l > f.r + 7 || l < 1) continue
    // Only the bag is solid; what hangs under it is not.
    if (tmp.y < -f.r * 0.55) continue
    // Taut and springy: you bounce.
    tmp.y /= flat
    tmp.normalize()
    craft.pos.addScaledVector(tmp, f.r + 7 - l)
    const into = -craft.vel.dot(tmp)
    if (into > 0) {
      craft.vel.addScaledVector(tmp, into * 1.5)
      if (into > 14) {
        sim.shake = Math.max(sim.shake, Math.min(0.6, into / 200)); sim.rumble.low = Math.max(sim.rumble.low, Math.min(1, into / 120))
        if (f.rung > 0.5) play('drum', f.pos, Math.min(1, into / 120))
        f.rung = 0
      }
      if (tmp.y > 0.6) discover('floater.bounce')
    }
  }
}
