/** Tiling noise, made once at startup and shared by the cloud shader and the game rules. */

export function hash(n: number) {
  let x = Math.imul(n ^ (n >>> 16), 0x45d9f3b)
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}
export function rng(seed: number) {
  let i = seed * 7919
  return () => hash(++i)
}
const mod = (a: number, n: number) => ((a % n) + n) % n
const cellHash = (x: number, y: number, z: number, s: number) => hash(x * 73 + y * 5147 + z * 90011 + s * 700001)
const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10)

/** Value noise on a lattice of `n` cells that repeats every 1. */
export function value3(x: number, y: number, z: number, n: number, seed: number) {
  x *= n; y *= n; z *= n
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  const u = fade(x - xi), v = fade(y - yi), w = fade(z - zi)
  const c = (a: number, b: number, d: number) => cellHash(mod(xi + a, n), mod(yi + b, n), mod(zi + d, n), seed)
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v),
    w,
  )
}

/** 1 at a cell's point, 0 far from any: billows. */
function worley3(x: number, y: number, z: number, n: number, pts: Float32Array) {
  x *= n; y *= n; z *= n
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z)
  let best = 9
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
    const i = (mod(xi + a, n) + n * (mod(yi + b, n) + n * mod(zi + c, n))) * 3
    const dx = xi + a + pts[i] - x, dy = yi + b + pts[i + 1] - y, dz = zi + c + pts[i + 2] - z
    const d = dx * dx + dy * dy + dz * dz
    if (d < best) best = d
  }
  return Math.max(0, 1 - Math.sqrt(best))
}
function worleyPoints(n: number, seed: number) {
  const r = rng(seed)
  return Float32Array.from({ length: n * n * n * 3 }, r)
}

export const cloudNoiseSize = 64
/** R: soft billowing shapes. G: fine billows that eat away the edges. */
export function makeCloudNoise() {
  const s = cloudNoiseSize
  const out = new Uint8Array(s * s * s * 2)
  const p4 = worleyPoints(4, 11), p8 = worleyPoints(8, 12), p16 = worleyPoints(16, 13)
  let i = 0
  for (let z = 0; z < s; z++) for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) {
    const u = x / s, v = y / s, w = z / s
    const soft = value3(u, v, w, 4, 1) * 0.55 + value3(u, v, w, 8, 2) * 0.3 + value3(u, v, w, 16, 3) * 0.15
    const a = worley3(u, v, w, 4, p4), b = worley3(u, v, w, 8, p8), c = worley3(u, v, w, 16, p16)
    const billow = a * 0.6 + b * 0.28 + c * 0.12
    out[i++] = Math.min(255, Math.max(0, (soft * 0.5 + billow * 0.75) * 255))
    out[i++] = Math.min(255, (b * 0.6 + c * 0.55) * 255)
  }
  return out
}
