import { layers, spotTuning, thermalTuning, timeTuning } from '../config/tuning.ts'
import { hash, makeCloudNoise, cloudNoiseSize, value3 } from './noise.ts'

/** The weather map repeats every this many metres. All cloud noise repeats inside it. */
export const weatherSpan = 64000
export const weatherSize = 256
export const cloudPeriod = 8000

const mod = (a: number, n: number) => ((a % n) + n) % n
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** R: how tall the clouds stand, stretched into belts. G: chasms that open down to the brown layer. */
function makeWeather() {
  const s = weatherSize
  const out = new Uint8Array(s * s * 4)
  for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const u = x / s, v = y / s
    const warp = (value3(u, v, 0.3, 4, 21) - 0.5) * 0.1
    const belts = 0.5 + 0.5 * Math.sin((v + warp) * Math.PI * 2 * 3)
    const lumps = value3(u, v, 0.5, 8, 22) * 0.55 + value3(u, v, 0.5, 20, 23) * 0.45
    const tall = smooth(0.32, 0.78, lumps * 0.8 + belts * 0.22)
    const crack = 1 - Math.abs(value3(u + warp, v, 0.7, 6, 24) * 2 - 1)
    const chasm = smooth(0.8, 0.97, crack * 0.9 + (1 - belts) * 0.13) * (1 - tall * 0.8)
    const i = (y * s + x) * 4
    out[i] = tall * 255
    out[i + 1] = chasm * 255
    out[i + 2] = 0
    out[i + 3] = 255
  }
  return out
}

let weather: Uint8Array | undefined
let noise: Uint8Array | undefined
export const weatherPixels = () => (weather ??= makeWeather())
export const noisePixels = () => (noise ??= makeCloudNoise())

export function weatherAt(x: number, z: number): [number, number] {
  const px = weatherPixels(), s = weatherSize
  const fx = mod(x / weatherSpan, 1) * s - 0.5, fz = mod(z / weatherSpan, 1) * s - 0.5
  const xi = Math.floor(fx), zi = Math.floor(fz), u = fx - xi, v = fz - zi
  const at = (a: number, b: number, c: number) => px[(mod(zi + b, s) * s + mod(xi + a, s)) * 4 + c] / 255
  const mix = (c: number) => (at(0, 0, c) * (1 - u) + at(1, 0, c) * u) * (1 - v) + (at(0, 1, c) * (1 - u) + at(1, 1, c) * u) * v
  return [mix(0), mix(1)]
}

function noiseAt(x: number, y: number, z: number) {
  const s = cloudNoiseSize, px = noisePixels()
  const c = (v: number) => Math.floor(mod(v / cloudPeriod, 1) * s)
  return px[(c(z) * s * s + c(y) * s + c(x)) * 2] / 255
}

export const spotDistance = (x: number, z: number) => Math.hypot(x - spotTuning.x, z - spotTuning.z)
/** How high the Red Spot's cloud stands at a distance from its middle. The cloud shader has the same line. */
export const spotTop = (r: number) => -1700 + (spotTuning.top + 1700) * smooth(spotTuning.eye, spotTuning.crest, r) * (1 - 0.72 * smooth(6200, spotTuning.edge, r))

/** Roughly what the cloud shader draws here, without its fine detail. Used for turbulence and whiteouts. */
export function cloudAt(x: number, y: number, z: number) {
  if (y > spotTuning.top + 400) return 0
  const r = spotDistance(x, z)
  if (r < spotTuning.edge) return y < spotTop(r) - 250 && y > -3200 ? 0.7 : 0
  const [tall, chasm] = weatherAt(x, z)
  const n = noiseAt(x, y, z)
  const shape = (base: number, top: number, cover: number) => {
    const h = (y - base) / (top - base)
    if (h <= 0 || h >= 1) return 0
    const profile = smooth(0, 0.14, h) * (1 - smooth(0.5, 1, h))
    return Math.max(0, n * (0.45 + 0.55 * profile) * Math.min(1, profile * 3) - (1 - cover)) / cover
  }
  return Math.min(1, shape(-1500, -600 + 3500 * tall * tall, (0.44 + 0.3 * tall) * (1 - chasm * 0.85)) * 2.5)
}

/** True where the deep canyons are open air. The cloud shader has the same walls. */
export function canyonOpen(x: number, y: number, z: number) {
  const h = (y + 7000) / 5300
  if (h > 1) return true
  const rough = noiseAt((x / 4000 + 0.37) * cloudPeriod, ((y * 2.2) / 4000 + 0.37) * cloudPeriod, (z / 4000 + 0.37) * cloudPeriod) - 0.6
  return noiseAt(x, 2900, z) + rough * 0.3 < 0.625 + 0.075 * h * h + 0.12 * smooth(0.75, 1, h) - 0.01
}

export const layerAt = (y: number) => layers.find((l) => y >= l.floor)!

export type Thermal = { x: number; z: number; strength: number }
const thermalCache = new Map<string, Thermal>()
/** One column of rising air in each cell of the map, standing under its tallest cloud. */
export function thermalIn(cx: number, cz: number): Thermal {
  const key = `${cx},${cz}`
  let t = thermalCache.get(key)
  if (t) return t
  const { cell } = thermalTuning
  let best = -1
  t = { x: 0, z: 0, strength: 0 }
  for (let i = 0; i < 7; i++) {
    const x = (cx + 0.15 + 0.7 * hash(cx * 911 + cz * 3571 + i * 17)) * cell
    const z = (cz + 0.15 + 0.7 * hash(cx * 733 + cz * 1613 + i * 29 + 5)) * cell
    const score = weatherAt(x, z)[0]
    if (score > best) {
      best = score
      t = { x, z, strength: 0.65 + 0.35 * score }
    }
  }
  if (thermalCache.size > 400) thermalCache.clear()
  thermalCache.set(key, t)
  return t
}
export function thermalsNear(x: number, z: number, count = 4): Thermal[] {
  const { cell } = thermalTuning
  const cx = Math.floor(x / cell), cz = Math.floor(z / cell)
  const all: Thermal[] = []
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) all.push(thermalIn(cx + a, cz + b))
  const d = (t: Thermal) => (t.x - x) ** 2 + (t.z - z) ** 2
  return all.sort((p, q) => d(p) - d(q)).slice(0, count)
}
/** Speed of rising air, m/s. */
export function liftAt(x: number, y: number, z: number) {
  const { radius, strength, floor, top } = thermalTuning
  const t = thermalsNear(x, z, 1)[0]
  const r = Math.hypot(t.x - x, t.z - z) / radius
  const tall = smooth(floor - 600, floor + 600, y) * (1 - smooth(top - 500, top + 500, y))
  return strength * t.strength * Math.exp(-r * r * 1.4) * tall
}

const mix3 = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number]
/** Sun, moonlight and air colours for a time of day, 0 to 1 from sunrise. */
export function lightAt(tod: number) {
  const a = tod * Math.PI * 2
  const el = Math.sin(a)
  const sun = norm([Math.cos(a) * 0.8, el, -0.55])
  const day = smooth(-0.1, 0.22, el)
  const low = 1 - smooth(0.02, 0.5, el)
  const sunUp = smooth(-0.1, 0.03, el)
  const moonUp = 1 - smooth(-0.22, -0.1, el)
  const moon = norm([-0.45, 0.62, -0.5])
  const key = sunUp > 0.001 ? sun : moon
  const sunCol = mix3([6.0, 4.95, 3.75], [6.6, 3.35, 1.45], low).map((v) => v * sunUp)
  const moonCol = [0.2, 0.27, 0.42].map((v) => v * moonUp)
  return {
    sun, moon, day, low, elevation: el,
    key: key as [number, number, number],
    keyColor: sunCol.map((v, i) => v + (sunUp > 0.001 ? 0 : moonCol[i])) as [number, number, number],
    zenith: mix3([0.008, 0.013, 0.035], mix3([0.105, 0.15, 0.245], [0.10, 0.105, 0.185], low), day),
    horizon: mix3([0.022, 0.026, 0.05], mix3([0.70, 0.53, 0.395], [0.82, 0.47, 0.235], low), day),
    ambient: mix3([0.03, 0.04, 0.075], mix3([0.40, 0.375, 0.37], [0.35, 0.265, 0.25], low), day),
  }
}
function norm(v: number[]): [number, number, number] {
  const l = Math.hypot(v[0], v[1], v[2])
  return [v[0] / l, v[1] / l, v[2] / l]
}
export const advanceTime = (tod: number, dt: number) => (tod + dt / timeTuning.dayLength) % 1
