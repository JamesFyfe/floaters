import { Vector3 } from 'three'
import { rng } from '../game/noise.ts'
import { meshBuilder } from './grid.ts'

export const ribs = 18

/**
 * A Floater, half a width across at size 1. `aKind` x: 0 bag, 1 the fleshy root under it, 2 tentacle.
 * y: how far down the part. z: a random phase. w: thickness, for tentacles.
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
  return build()
}

/**
 * A flyer like a small dragon: half a span is 1, nose toward -z.
 * `aKind` x: 0 body, 1 wing. y: out along the wing, or down the body. z: how near a finger bone.
 */
export function makeFlyerGeometry() {
  const { grid, build } = meshBuilder()
  const fingers = [0.34, 0.58, 0.8, 1]
  for (const side of [1, -1]) {
    grid(34, 9, false, (s, c, o) => {
      const lead = s < 0.34 ? -0.12 - 0.5 * s : -0.29 + (s - 0.34) ** 1.25 * 0.92
      // Skin hangs in curves between the finger bones.
      let from = 0, to = fingers[0]
      for (const f of fingers) { if (s <= f + 1e-6) { to = f; break } from = f }
      const hang = Math.sin(Math.min(1, Math.max(0, (s - from) / (to - from))) * Math.PI)
      const trail = 0.46 - 0.10 * s - 0.17 * hang * (0.5 + s * 0.5)
      const z = lead + (Math.max(trail, lead + 0.004) - lead) * c
      o.set(side * (0.05 + 0.95 * s), 0.035 + 0.05 * Math.sin(s * Math.PI) - 0.03 * hang * c, z)
    }, (s, c) => {
      const near = Math.min(...fingers.map((f) => Math.abs(s - f + (1 - c) * (f - 0.34) * 0.75)))
      return [1, s, Math.max(Math.exp(-((near / 0.02) ** 2)), Math.exp(-((c / 0.07) ** 2))), side]
    }, side < 0)
  }
  const girth = (u: number) => u < 0.16 ? 0.052 * Math.sin((u / 0.16) * 2.4) ** 0.6 + 0.004 : u < 0.24 ? 0.034 + (u - 0.16) * 0.2 : 0.05 + 0.042 * Math.exp(-(((u - 0.36) / 0.09) ** 2)) - (u > 0.4 ? ((u - 0.4) / 0.6) ** 0.7 * 0.046 : 0)
  grid(54, 12, true, (u, v, o) => {
    const t = v * Math.PI * 2, w = Math.max(0.002, girth(u))
    // A leaf-shaped fin at the end of the tail.
    const fin = u > 0.86 ? 0.13 * Math.sin(((u - 0.86) / 0.14) * Math.PI) ** 0.8 : 0
    o.set(Math.cos(t) * (w + fin), Math.sin(t) * w * (fin > 0.01 ? 0.35 : 0.9) + 0.03 * Math.exp(-(((u - 0.08) / 0.07) ** 2)), -0.62 + u * 2.0)
  }, (u) => [0, u, 0, 0], true)
  return build()
}
