import { SplineCurve, Vector2, type BufferGeometry } from 'three'
import { rng } from '../game/noise.ts'
import { meshBuilder } from './grid.ts'

/** Scallops round the skirt. A tentacle hangs from each notch. */
export const lappets = 16

/**
 * A Drifter: a bell one unit across from middle to rim, long tentacles from the skirt, and frilled arms from the mouth.
 * `aKind` x: 0 bell, 1 tentacle, 2 arm. y: how far along. z: a phase of its own. w: its length, or across an arm.
 */
export function makeDrifterGeometry(into: BufferGeometry) {
  const { grid, build } = meshBuilder(), r = rng(29)
  const profile = new SplineCurve([[0, 1], [0.36, 0.95], [0.68, 0.74], [0.9, 0.4], [0.98, 0.05], [0.86, -0.24], [0.6, -0.36], [0.46, -0.3], [0.3, -0.12], [0, 0]].map(([x, y]) => new Vector2(x, y)))
  const p = new Vector2()
  grid(38, 96, true, (u, v, o) => {
    profile.getPoint(0.0008 + u * 0.99, p)
    const a = v * Math.PI * 2, low = Math.min(1, Math.max(0, (0.5 - p.y) / 0.75)), scallop = Math.abs(Math.cos((a * lappets) / 2))
    // The skirt is cut into scallops, and shallow ribs run up from the notches.
    const hem = Math.exp(-(((p.y + 0.31) / 0.10) ** 2)) * Math.min(1, p.x / 0.5)
    const wide = p.x * (1 - 0.045 * low * low * (1 - scallop) ** 2)
    o.set(Math.cos(a) * wide, p.y - hem * (0.10 * scallop - 0.05), Math.sin(a) * wide)
  }, (u) => [0, u, 0, 0], true)
  for (let i = 0; i < lappets; i++) {
    const a = ((i + 0.5) / lappets) * Math.PI * 2, long = 1.3 + (i % 3) * 0.6 + r() * 0.4, ph = r() * 6.28
    grid(22, 4, true, (s, v, o) => {
      const t = v * Math.PI * 2, w = 0.016 * (1 - s) ** 0.6 + 0.006
      o.set(Math.cos(a) * 0.76 + Math.cos(t) * w, -0.13 - s * long, Math.sin(a) * 0.76 + Math.sin(t) * w)
    }, (s) => [1, s, ph, long], false)
  }
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, long = 1.15 + r() * 0.5, ph = r() * 6.28
    grid(34, 8, true, (s, v, o) => {
      // A thin ribbon with a gathered edge.
      const t = v * Math.PI * 2, wide = 0.13 * Math.sin(Math.min(1, s * 0.93 + 0.07) * Math.PI) ** 0.7 + 0.008
      const across = Math.cos(t) * wide, thick = Math.sin(t) * 0.012 + Math.sin(s * 44 + ph + Math.sign(across)) * 0.045 * (across / wide) ** 2 * Math.min(1, s * 6)
      const turn = a + s * 1.6, out = 0.17 + 0.05 * s
      o.set(Math.cos(a) * out - Math.sin(turn) * across + Math.cos(turn) * thick, -0.10 - s * long, Math.sin(a) * out + Math.cos(turn) * across + Math.sin(turn) * thick)
    }, (s, v) => [2, s, ph, Math.cos(v * Math.PI * 2)], false)
  }
  return build(into)
}
