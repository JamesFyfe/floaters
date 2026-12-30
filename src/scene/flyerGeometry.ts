import { Vector3 } from 'three'
import { meshBuilder } from './grid.ts'

const fingers = [0.34, 0.58, 0.8, 1]
/** Where the leading edge bends: the wrist. */
const wrist = 0.34

/** The skin of a wing: s from shoulder to tip, c from the leading edge to the trailing one. */
function wingAt(s: number, c: number, o: Vector3) {
  const lead = s < wrist ? -0.12 - 0.5 * s : -0.29 + (s - wrist) ** 1.25 * 0.92
  // Skin hangs in curves between the finger bones.
  let from = 0, to = fingers[0]
  for (const f of fingers) { if (s <= f + 1e-6) { to = f; break } from = f }
  const hang = Math.sin(Math.min(1, Math.max(0, (s - from) / (to - from))) * Math.PI)
  const trail = 0.46 - 0.10 * s - 0.17 * hang * (0.5 + s * 0.5)
  return o.set(0.05 + 0.95 * s, 0.035 + 0.05 * Math.sin(s * Math.PI) - 0.03 * hang * c, lead + (Math.max(trail, lead + 0.004) - lead) * c)
}
/** Finger bones fan out from the wrist: how far along the wing one is at a chord c. */
const boneAt = (f: number, c: number) => f - (1 - c) * (f - wrist) * 0.75

/** A smooth curve through [place, value] pairs. */
function through(points: [number, number][]) {
  return (x: number) => {
    let i = 0
    while (i < points.length - 2 && x > points[i + 1][0]) i++
    const [x0, y0] = points[i], [x1, y1] = points[i + 1], t = Math.min(1, Math.max(0, (x - x0) / (x1 - x0)))
    return y0 + (y1 - y0) * t * t * (3 - 2 * t)
  }
}
const girth = through([[-0.54, 0.028], [-0.38, 0.034], [-0.22, 0.060], [-0.06, 0.088], [0.12, 0.080], [0.32, 0.050], [0.6, 0.028], [1, 0.013], [1.38, 0.003]])
const spine = (z: number) => 0.062 * Math.exp(-(((z + 0.52) / 0.17) ** 2)) - 0.012 * Math.exp(-(((z - 0.1) / 0.2) ** 2))
const skullWide = through([[0, 0.026], [0.2, 0.046], [0.42, 0.050], [0.62, 0.031], [0.88, 0.024], [1, 0.004]])
const skullTall = through([[0, 0.027], [0.22, 0.042], [0.42, 0.036], [0.62, 0.020], [0.88, 0.014], [1, 0.003]])

/**
 * A flyer like a small dragon: half a span is 1, nose toward -z. The shader bends it by place, so every part
 * near another moves with it.
 * `aKind` x: 0 hide, 1 wing, 2 leg, 3 horn, 4 lower jaw, 5 the vane of the tail, 6 eye.
 * y: how far out along the part. z: how near a finger bone, or 1 for a claw or tooth.
 */
export function makeFlyerGeometry(hunter = false) {
  const { grid, build } = meshBuilder()
  const at = new Vector3(), ahead = new Vector3(), along = new Vector3(), across = new Vector3(), up = new Vector3()
  function tube(nu: number, nv: number, path: (u: number, o: Vector3) => void, wide: (u: number) => number, tall: (u: number) => number, tag: (u: number) => number[]) {
    grid(nu, nv, true, (u, v, o) => {
      path(u, at)
      path(Math.min(1, u + 0.01), ahead); path(Math.max(0, u - 0.01), along)
      along.subVectors(ahead, along).normalize()
      up.set(0, 1, 0)
      if (Math.abs(along.y) > 0.95) up.set(0, 0, 1)
      across.crossVectors(up, along).normalize(); up.crossVectors(along, across)
      const a = v * Math.PI * 2
      o.copy(at).addScaledVector(across, Math.cos(a) * Math.max(0.0008, wide(u))).addScaledVector(up, Math.sin(a) * Math.max(0.0008, tall(u)))
    }, tag, true)
  }
  /** A curved cone: horns, spines, teeth and claws. */
  function spike(from: number[], to: number[], fat: number, bow: number, tag: (u: number) => number[], flat = 1, nu = 5) {
    const r = (u: number) => fat * (1 - u) ** 0.8
    tube(nu, 5, (u, o) => o.set(from[0] + (to[0] - from[0]) * u, from[1] + (to[1] - from[1]) * u + bow * Math.sin(u * Math.PI), from[2] + (to[2] - from[2]) * u), (u) => r(u) * flat, r, tag)
  }

  // Trunk, neck and tail in one, then the skull.
  tube(60, 14, (u, o) => { const z = -0.54 + u * 1.92; o.set(0, spine(z), z) }, (u) => girth(-0.54 + u * 1.92), (u) => girth(-0.54 + u * 1.92) * 1.08, (u) => [0, u, 0, 0])
  tube(20, 14, (u, o) => o.set(0, 0.064 - 0.016 * u, -0.47 - u * 0.31), skullWide, skullTall, () => [0, 0, 0, 0])
  tube(10, 10, (u, o) => o.set(0, 0.036 - 0.006 * u, -0.55 - u * 0.215), (u) => 0.037 - 0.02 * u ** 1.4 - (u > 0.98 ? 0.012 : 0), (u) => 0.013 - 0.005 * u - (u > 0.98 ? 0.007 : 0), (u) => [4, u, 0, 0])
  tube(12, 8, (u, o) => o.set(0, spine(1.3), 1.08 + u * 0.4), (u) => 0.095 * Math.sin(u ** 0.7 * Math.PI) ** 0.9, (u) => 0.012 * (1 - u), (u) => [5, u, 0, 0])
  // A ridge of spines from the neck to the tail.
  const ridge = hunter ? 17 : 9
  for (let i = 0; i < ridge; i++) {
    const z = -0.42 + (i / (ridge - 1)) * 1.3, y = spine(z) + girth(z), tall = (hunter ? 0.055 : 0.035) * (0.45 + 0.55 * Math.sin(((i + 1) / (ridge + 1)) * Math.PI))
    spike([0, y - 0.006, z], [0, y + tall, z + 0.05], 0.017, 0, (u) => [3, u, 0, 0], 0.35, 3)
  }

  for (const side of [1, -1]) {
    grid(40, 11, false, (s, c, o) => { wingAt(s, c, o); o.x *= side }, (s, c) => {
      const near = Math.min(...fingers.map((f) => Math.abs(s - boneAt(f, c))))
      return [1, s, Math.max(Math.exp(-((near / 0.02) ** 2)), Math.exp(-((c / 0.07) ** 2))), side]
    }, side < 0)
    // Arm and fingers stand out from the skin.
    const bone = (s: (u: number) => number, c: (u: number) => number, fat: number, thin: number) =>
      tube(16, 6, (u, o) => { wingAt(s(u), c(u), o); o.x *= side }, (u) => fat + (thin - fat) * u, (u) => fat + (thin - fat) * u, (u) => [1, s(u), 1, side])
    bone((u) => u * wrist, () => 0.03, 0.026, 0.014)
    bone((u) => wrist + u * (1 - wrist), () => 0.02, 0.013, 0.003)
    for (const f of fingers.slice(0, 3)) bone((u) => boneAt(f, u), (u) => u, 0.010, 0.002)
    wingAt(wrist, 0, at)
    spike([side * at.x, at.y, at.z + 0.01], [side * (at.x + 0.02), at.y - 0.02, at.z - 0.075], 0.011, 0.018, () => [1, wrist, 1, side])

    // Horns, brow and eyes.
    spike([side * 0.030, 0.090, -0.555], [side * (hunter ? 0.085 : 0.055), hunter ? 0.150 : 0.120, hunter ? -0.33 : -0.44], 0.013, 0.018, (u) => [3, u, 0, 0], 1, 8)
    if (hunter) {
      spike([side * 0.042, 0.062, -0.54], [side * 0.105, 0.052, -0.40], 0.010, -0.012, (u) => [3, u, 0, 0], 1, 6)
      for (let i = 0; i < 6; i++) {
        const u = 0.52 + i * 0.075, x = skullWide(u) * 0.88, z = -0.47 - u * 0.31, long = i === 4 ? 0.026 : 0.014
        spike([side * x, 0.050 - 0.010 * u, z], [side * x * 0.92, 0.050 - 0.010 * u - long, z + 0.004], 0.0038, 0, (t) => [3, 0.2 - t * 0.2, 1, 0], 1, 2)
        spike([side * x * 0.86, 0.036, z + 0.012], [side * x * 0.84, 0.036 + long * 0.8, z + 0.014], 0.0034, 0, () => [4, Math.max(0, (-0.55 - z) / 0.215), 1, 0], 1, 2)
      }
    }
    const big = hunter ? 0.0115 : 0.014
    grid(8, 10, true, (u, v, o) => {
      const t = 0.02 + u * 3.1, a = v * Math.PI * 2
      o.set(side * 0.041 + Math.sin(t) * Math.cos(a) * big * 0.7, 0.074 + Math.cos(t) * big, -0.60 + Math.sin(t) * Math.sin(a) * big * 1.35)
    }, () => [6, 0, 0, side], true)

    // Hind legs, folded back along the belly until they are wanted.
    const knee = [0.092, -0.085, 0.31], ankle = [0.068, -0.078, 0.47]
    tube(12, 7, (u, o) => {
      const k = u < 0.5 ? u * 2 : u * 2 - 1, a = u < 0.5 ? [0.045, -0.035, 0.18] : knee, b = u < 0.5 ? knee : ankle
      o.set(side * (a[0] + (b[0] - a[0]) * k), a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k)
    }, (u) => 0.030 * (1 - u) ** 1.3 + 0.010, (u) => 0.034 * (1 - u) ** 1.3 + 0.010, (u) => [2, u, 0, side])
    for (const toe of [-1, 0, 1]) spike([side * ankle[0], ankle[1], ankle[2] - 0.01], [side * (ankle[0] + toe * 0.032), ankle[1] - 0.03, ankle[2] + 0.095], 0.010, 0.022, () => [2, 1, 1, side], 1, 6)
  }
  return build()
}
