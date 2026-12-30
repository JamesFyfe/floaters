import { Vector3 } from 'three'
import { rng } from '../game/noise.ts'
import { meshBuilder } from './grid.ts'

export const ribs = 18

/**
 * A Floater, half a width across at size 1. `aKind` x: 0 bag, 1 the fleshy root under it, 2 tentacle.
 * y: how far down the part. z: a random phase. w: thickness, for tentacles, or over 1 for the frilled arms.
 */
export function makeFloaterGeometry() {
  const { grid, build } = meshBuilder(), r = rng(19)
  grid(96, 252, true, (u, v, o) => {
    const t = 0.004 + u * 2.62, an = v * Math.PI * 2
    const s = Math.sin(t), c = Math.cos(t)
    // Each rib swells between tight seams, and the seams run out at the crown and the root.
    const deep = 0.21 * Math.sin(Math.min(1, t / 2.9) * Math.PI) ** 0.55
    const lobe = 1 - deep + deep * Math.abs(Math.cos((an * ribs) / 2)) ** 0.62
    const uneven = 1 + 0.02 * Math.sin(an * 3 + 1) + 0.014 * Math.sin(an * 5 + t * 3)
    const wide = s ** 0.86 * lobe * uneven
    o.set(Math.cos(an) * wide, (c > 0 ? 0.78 : 0.70) * c * (0.94 + 0.06 * lobe) - 0.09 * Math.exp(-((t / 0.3) ** 2)), Math.sin(an) * wide)
  }, (u) => [0, u, 0, 0], true)
  // The root: a gnarled cone, ridged where the great tentacles leave it.
  grid(26, 120, true, (u, v, o) => {
    const an = v * Math.PI * 2
    const ridge = 1 + 0.12 * Math.cos(an * ribs) * Math.min(1, u * 3) + 0.07 * Math.sin(an * 7 + u * 9) + 0.05 * Math.sin(an * 11 - u * 14)
    const wide = (0.40 * (1 - u) ** 0.8 + 0.13 * (1 - u * u) + 0.02) * ridge
    o.set(Math.cos(an) * wide, -0.56 - u * 0.62, Math.sin(an) * wide)
  }, (u) => [1, u, 0, 0], true)
  const tentacle = (an: number, from: number, y: number, long: number, fat: number, flare: number, nu: number, nv: number) => {
    const ph = r() * 6.28, curl = (r() - 0.5) * 1.6
    const mid = new Vector3()
    grid(nu, nv, true, (s, v, o) => {
      const t = v * Math.PI * 2
      // Out from the root like a buttress, then down.
      const out = from + flare * (1 - Math.exp(-s * 5)) + 0.07 * Math.sin(s * 7 + ph) * s
      const turn = an + curl * s * s * 0.5
      mid.set(Math.cos(turn) * out, y - long * (s ** 1.25) * 0.92 - 0.05 * s, Math.sin(turn) * out)
      const knots = 1 + 0.16 * Math.sin(s * 34 + ph) * (1 - s) + 0.10 * Math.sin(s * 61)
      const w = fat * ((1 - s) ** 1.35 * knots + 0.07)
      const across = Math.cos(t) * w, along = Math.sin(t) * w
      o.set(mid.x - Math.sin(turn) * across + Math.cos(turn) * along, mid.y + along * 0.35, mid.z + Math.cos(turn) * across + Math.sin(turn) * along)
    }, (s) => [2, s, ph, fat], true)
  }
  for (let i = 0; i < ribs; i++) tentacle(((i + 0.5) / ribs) * Math.PI * 2, 0.40 + 0.05 * r(), -0.60 - 0.05 * r(), 1.0 + 0.95 * r(), 0.056 + 0.016 * r(), 0.10 + 0.26 * r(), 40, 9)
  for (let i = 0; i < 26; i++) tentacle(r() * 6.28, 0.06 + 0.26 * r(), -0.82 - 0.2 * r(), 0.7 + 1.0 * r(), 0.022 + 0.022 * r(), 0.05 + 0.2 * r(), 30, 6)
  for (let i = 0; i < 44; i++) tentacle(r() * 6.28, 0.42 + 0.2 * r(), -0.56 + 0.08 * r(), 0.35 + 0.8 * r() * r() + 0.1, 0.009 + 0.008 * r(), 0.04 + 0.14 * r(), 20, 4)
  // Frilled arms from the mouth, like torn silk. A thickness over 1 marks them.
  for (let i = 0; i < 9; i++) {
    const an = (i / 9) * 6.283 + 0.4 * r(), long = 0.75 + 0.6 * r(), ph = r() * 6.28, from = 0.10 + 0.12 * r()
    grid(54, 10, true, (s, v, o) => {
      const t = v * Math.PI * 2, wide = 0.095 * Math.sin(Math.min(1, s * 0.94 + 0.06) * Math.PI) ** 0.6 + 0.004
      const across = Math.cos(t) * wide, edge = (across / wide) ** 2 * Math.min(1, s * 5)
      const thick = Math.sin(t) * 0.006 + (Math.sin(s * 52 + ph + Math.sign(across) * 1.3) * 0.030 + Math.sin(s * 97 + ph) * 0.012) * edge
      const turn = an + s * 2.2, out = from + 0.10 * s
      o.set(Math.cos(an) * out - Math.sin(turn) * across + Math.cos(turn) * thick, -0.98 - s * long, Math.sin(an) * out + Math.cos(turn) * across + Math.sin(turn) * thick)
    }, (s, v) => [2, s, ph, 1.1 + 0.8 * Math.abs(Math.cos(v * Math.PI * 2))], false)
  }
  return build()
}
