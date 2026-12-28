import { Vector3 } from 'three'
import { rng } from '../noise.ts'
import { thermalsNear, type Thermal } from '../sky.ts'

/** What every creature can sense: the time of day, food, and lights drifting in the air. No creature lives here. */

export const chance = rng(77)
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t) }
/** Moves a number toward another at a rate per second, whatever the frame rate. */
export const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * (1 - Math.exp(-rate * dt))
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))

/** The parts of a day that matter to living things, each 0 to 1. `tod` runs from sunrise. */
export function dayParts(tod: number) {
  const height = Math.sin(tod * Math.PI * 2)
  const near = (at: number, wide: number) => { const d = Math.abs(((tod - at + 1.5) % 1) - 0.5); return 1 - smooth(wide * 0.45, wide, d) }
  return { height, night: smooth(0.0, -0.22, height), dawn: near(0.04, 0.09), dusk: near(0.47, 0.08) }
}
export type DayParts = ReturnType<typeof dayParts>

// Food. Motes gather in rising air, get eaten, and take a few minutes to come back.
const eaten = new WeakMap<Thermal, { left: number; at: number }>()
const regrow = 1 / 200
export function foodIn(t: Thermal, time: number) {
  const e = eaten.get(t)
  return e ? Math.min(1, e.left + (time - e.at) * regrow) : 1
}
export function eat(t: Thermal, time: number, amount: number) {
  eaten.set(t, { left: clamp(foodIn(t, time) - amount), at: time })
}
/** The nearest column worth visiting. */
export function findFood(x: number, z: number, time: number, reach: number) {
  let best: Thermal | null = null, score = 0
  for (const t of thermalsNear(x, z, 9)) {
    const d = Math.hypot(t.x - x, t.z - z)
    const s = foodIn(t, time) * t.strength * (1 - d / reach)
    if (d < reach && s > score && foodIn(t, time) > 0.3) { best = t; score = s }
  }
  return best
}

// Sparks: loose lights that fall, rise or swirl. Shed skin, spores, scraps and trails are all made of them.
export const mostSparks = 3600
export const sparks = {
  pos: new Float32Array(mostSparks * 3), vel: new Float32Array(mostSparks * 3),
  /** Colour, size in metres, and how bright it is now. */
  look: new Float32Array(mostSparks * 3),
  age: new Float32Array(mostSparks), life: new Float32Array(mostSparks), kind: new Uint8Array(mostSparks), next: 0,
}
export type SparkKind = 'gold' | 'teal' | 'ember' | 'blue'
const kinds: SparkKind[] = ['gold', 'teal', 'ember', 'blue']
/** How fast each kind settles to, up or down, m/s. */
const settle = [-7, 5, -14, 2]
export function spark(kind: SparkKind, at: Vector3, spread: number, o: { vel?: Vector3; kick?: number; life?: number; size?: number; n?: number } = {}) {
  const s = sparks
  for (let k = o.n ?? 1; k > 0; k--) {
    const i = s.next, r = () => chance() * 2 - 1
    s.next = (i + 1) % mostSparks
    s.pos.set([at.x + r() * spread, at.y + r() * spread, at.z + r() * spread], i * 3)
    const kick = o.kick ?? 4
    s.vel.set([(o.vel?.x ?? 0) + r() * kick, (o.vel?.y ?? 0) + r() * kick, (o.vel?.z ?? 0) + r() * kick], i * 3)
    s.kind[i] = kinds.indexOf(kind)
    s.look.set([s.kind[i], (o.size ?? 5) * (0.6 + chance() * 0.8), 0], i * 3)
    s.age[i] = 0; s.life[i] = (o.life ?? 9) * (0.6 + chance() * 0.8)
  }
}
export function stepSparks(dt: number, time: number) {
  const s = sparks
  const slow = Math.exp(-dt * 0.9)
  for (let i = 0; i < mostSparks; i++) {
    if (s.life[i] <= 0) continue
    s.age[i] += dt
    const a = s.age[i] / s.life[i], j = i * 3
    if (a >= 1) { s.life[i] = 0; s.look[j + 2] = 0; continue }
    s.vel[j] *= slow; s.vel[j + 2] *= slow
    s.vel[j + 1] += (settle[s.kind[i]] - s.vel[j + 1]) * (1 - slow)
    s.pos[j] += (s.vel[j] + Math.sin(time * 0.7 + i) * 3) * dt
    s.pos[j + 1] += s.vel[j + 1] * dt
    s.pos[j + 2] += (s.vel[j + 2] + Math.cos(time * 0.6 + i * 1.7) * 3) * dt
    s.look[j + 2] = Math.min(1, a * 9) * (1 - a) * (0.75 + 0.25 * Math.sin(time * 5 + i))
  }
}
