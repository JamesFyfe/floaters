/**
 * The Giant's body in her own frame: metres at scale 1, nose toward -z, up +y.
 * The mesh, the shader and the flight rules all use these, so what you see is what you touch.
 */
export const giantLength = 3000
export const giantHalf = giantLength / 2

/** 0 at the nose and tail, 1 at the fullest part. */
export function girth(u: number) {
  if (u <= 0 || u >= 1) return 0
  return Math.pow(Math.sin(Math.PI * Math.pow(u, 0.62)), 0.72) * (1 - 0.28 * u)
}
export const halfWidth = (u: number) => 440 * girth(u)
export const backHeight = (u: number) => 300 * girth(u)
export const bellyDepth = (u: number) => 370 * girth(u)

/** How far her swimming lifts the body at z. Mirrored in the vertex shader. */
export function swim(z: number, time: number) {
  const u = (z + giantHalf) / giantLength
  return Math.sin(time * 0.42 - z * 0.0021) * 40 * (0.25 + 2.4 * u * u)
}

/** Rough distance from a point to her skin, negative inside, with the way out. */
export function skinDistance(x: number, y: number, z: number, time: number, out?: { x: number; y: number; z: number }) {
  const zc = Math.max(-giantHalf + 25, Math.min(giantHalf - 60, z))
  const u = (zc + giantHalf) / giantLength
  const w = halfWidth(u), yy = y - swim(zc, time), h = yy > 0 ? backHeight(u) : bellyDepth(u)
  const r = Math.hypot(x, yy) || 1e-3
  const k = Math.hypot(x / w, yy / h)
  const side = r - r / Math.max(k, 1e-3)
  const end = z - zc
  if (out) {
    const nx = x / (w * w), ny = yy / (h * h), l = Math.hypot(nx, ny) || 1
    out.x = nx / l; out.y = ny / l; out.z = 0
    if (Math.abs(end) > 1 && side < 40) { out.x *= 0.4; out.y *= 0.4; out.z = Math.sign(end) }
    const m = Math.hypot(out.x, out.y, out.z) || 1
    out.x /= m; out.y /= m; out.z /= m
  }
  return Math.abs(end) > 1 ? Math.hypot(Math.max(0, side), end) : side
}

export const padZ = -210
export const padU = (padZ + giantHalf) / giantLength
export const eyeU = 0.075
export const eyeSpot = (() => {
  const a = 0.12
  return { x: halfWidth(eyeU) * Math.cos(a), y: backHeight(eyeU) * Math.sin(a), z: -giantHalf + eyeU * giantLength }
})()
export const eyeRadius = 40
