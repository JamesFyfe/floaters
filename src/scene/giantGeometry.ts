import { BufferAttribute, BufferGeometry, Vector3 } from 'three'
import { backHeight, bellyDepth, eyeU, giantHalf, giantLength, halfWidth, padU } from '../game/giantShape.ts'
import { rng } from '../game/noise.ts'

/**
 * One mesh for the whole animal. `aKind` tells the shader what each part is:
 * x: 0 body, 1 fin, 2 tendril, 3 garden. y: how far along the part, for bending. z: a random phase. w: side.
 */
export function makeGiantGeometry(detail = 1) {
  const pos: number[] = [], nor: number[] = [], kind: number[] = [], index: number[] = []
  const r = rng(77)
  const n = new Vector3(), a = new Vector3(), b = new Vector3()

  function grid(nu: number, nv: number, wrap: boolean, at: (u: number, v: number, out: Vector3) => void, tag: (u: number, v: number) => number[], flip = false) {
    const base = pos.length / 3
    const p = new Vector3(), pu = new Vector3(), pv = new Vector3()
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, eps = 1e-3
      at(u, v, p)
      at(Math.min(1, u + eps), v, pu)
      at(Math.max(0, u - eps), v, a)
      pu.sub(a)
      at(u, wrap ? v + eps : Math.min(1, v + eps), pv)
      at(u, wrap ? v - eps : Math.max(0, v - eps), b)
      pv.sub(b)
      n.crossVectors(pu, pv).normalize()
      if (flip) n.negate()
      if (!Number.isFinite(n.x) || n.lengthSq() < 0.5) n.set(0, 0, u < 0.5 ? -1 : 1)
      pos.push(p.x, p.y, p.z); nor.push(n.x, n.y, n.z); kind.push(...tag(u, v))
    }
    const w = nv + 1
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const q = base + i * w + j
      if (flip) index.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
      else index.push(q, q + 1, q + w, q + 1, q + w + 1, q + w)
    }
  }

  /** Soft swellings down her length. */
  const lobeAt = (u: number, an: number) => 1 + 0.022 * Math.cos(an * 9) * Math.sin(u * Math.PI) + 0.016 * Math.sin(u * 44)

  // Body: rings from nose to tail.
  grid(Math.round(150 * detail), Math.round(96 * detail), true, (u, v, o) => {
    const uu = 0.0006 + u * 0.9988, an = v * Math.PI * 2
    const lobe = lobeAt(uu, an)
    const s = Math.sin(an), c = Math.cos(an)
    // A shallow brow in front of the eyes and a flat place on the back to land on.
    const pad = Math.exp(-(((uu - padU) / 0.05) ** 2)) * Math.max(0, s) ** 12
    // A heavy brow over each eye and a full lower jaw give her a face.
    const side = Math.atan2(s, Math.abs(c))
    const brow = 0.075 * Math.exp(-(((uu - 0.072) / 0.03) ** 2) - ((side - 0.42) / 0.16) ** 2)
    const socket = -0.035 * Math.exp(-(((uu - eyeU) / 0.022) ** 2) - ((side - 0.12) / 0.14) ** 2)
    const jaw = 0.06 * Math.exp(-(((uu - 0.08) / 0.055) ** 2) - ((side + 0.62) / 0.26) ** 2)
    const face = 1 + brow + socket + jaw
    const h = s > 0 ? backHeight(uu) : bellyDepth(uu)
    o.set(c * halfWidth(uu) * lobe * face, s * h * (pad > 0.2 ? 1 : lobe) * face, -giantHalf + uu * giantLength)
  }, () => [0, 0, 0, 0], true)

  // Fins: closed, thin, swept back.
  const fin = (side: number, u0: number, root: number, span: number, sweep: number, drop: number, tip: number, torn = false) =>
    grid(Math.round(46 * detail), 20, true, (s, v, o) => {
      const an = v * Math.PI * 2
      let chord = root * (1 - s) ** 0.62 * (1 - tip) + root * tip * (1 - s ** 6)
      if (torn && s > 0.62 && s < 0.74) chord *= 0.5
      chord = Math.max(chord, 2)
      const z0 = -giantHalf + u0 * giantLength
      const thick = 34 * (1 - s) ** 1.2 * (root / 900) + 2.5
      const x = halfWidth(u0) * 0.72 + s * span
      o.set(side * x, -30 - drop * s * s + Math.sin(an) * thick, z0 + sweep * s ** 1.5 + Math.cos(an) * chord * 0.5 + chord * 0.12)
    }, (s) => [1, s * (span / 1500), u0, side], side < 0)
  fin(1, 0.36, 880, 1500, 760, 120, 0.12)
  fin(-1, 0.36, 880, 1500, 760, 120, 0.12, true)
  fin(1, 0.74, 420, 620, 420, 40, 0.1)
  fin(-1, 0.74, 420, 620, 420, 40, 0.1)
  // Tail flukes
  fin(1, 0.955, 330, 720, 460, -90, 0.08)
  fin(-1, 0.955, 330, 720, 460, -90, 0.08)

  // Tendrils under the belly.
  for (let i = 0; i < 34; i++) {
    const u = 0.3 + 0.55 * r(), an = Math.PI * (1.18 + 0.64 * r()), len = 380 + 1250 * r() * r() + 200, ph = r() * 6.28
    const x = Math.cos(an) * halfWidth(u) * 0.96, y = Math.sin(an) * bellyDepth(u) * 0.96, z = -giantHalf + u * giantLength
    const fat = 5 + 9 * r()
    grid(26, 5, true, (s, v, o) => {
      const t = v * Math.PI * 2, w = fat * (1 - s) ** 0.7 + 0.8
      const bead = 1 + 0.5 * Math.max(0, Math.sin(s * 60 + ph)) ** 6
      o.set(x + Math.cos(t) * w * bead, y - s * len, z + s * s * len * 0.5 + Math.sin(t) * w * bead)
    }, (s) => [2, s * (len / 1000), ph, 0], true)
  }

  // A ruff of feathered fronds behind the head, and feelers under the chin.
  for (const side of [1, -1]) for (let i = 0; i < 5; i++) {
    const u = 0.185 + i * 0.013, an = 0.62 - i * 0.27, len = 430 - Math.abs(i - 1.5) * 55, ph = i * 0.9 + (side > 0 ? 0 : 0.5)
    const x = Math.cos(an) * halfWidth(u) * 0.96, y = Math.sin(an) * (an > 0 ? backHeight(u) : bellyDepth(u)) * 0.96, z = -giantHalf + u * giantLength
    grid(Math.round(40 * detail), 8, true, (s, v, o) => {
      const t = v * Math.PI * 2, w = 40 * Math.sin(Math.min(1, s * 0.94 + 0.05) * Math.PI) ** 0.6 + 1.5
      const out = s * len * (1 - 0.32 * s), back = s * s * len * 0.8
      const across = Math.cos(t) * w, thick = Math.sin(t) * (4.5 * (1 - s) + 0.8)
      o.set(side * (x + Math.cos(an) * out + across * Math.sin(an) * 0.5), y + Math.sin(an) * out + 40 * s * s + across * 0.75 * Math.cos(an) + thick, z + back + across * 0.45)
    }, (s, v) => [2, s * 0.45, ph, 1 + Math.abs(Math.cos(v * Math.PI * 2))], side > 0)
  }
  for (let i = 0; i < 8; i++) {
    const u = 0.035 + 0.02 * (i % 4), an = Math.PI * (1.3 + 0.4 * (i / 7)), len = 150 + 120 * r(), ph = i * 1.3
    const x = Math.cos(an) * halfWidth(u) * 0.97, y = Math.sin(an) * bellyDepth(u) * 0.97, z = -giantHalf + u * giantLength
    grid(18, 5, true, (s, v, o) => {
      const t = v * Math.PI * 2, w = 7 * (1 - s) ** 0.8 + 0.7
      o.set(x + Math.cos(t) * w, y - s * len, z + s * s * len * 0.6 + Math.sin(t) * w)
    }, (s) => [2, s * (len / 600), ph, 0], true)
  }

  // Gardens on her back: fans, stalks and bulbs. These are what make her look as big as she is.
  const garden = Math.round(2200 * detail)
  for (let i = 0; i < garden; i++) {
    const u = 0.14 + 0.72 * r(), an = Math.PI * (0.5 + (r() - 0.5) * 0.72)
    if (Math.abs(u - padU) < 0.035 && Math.abs(an - Math.PI / 2) < 0.34) continue
    const patch = Math.sin(u * 61) * Math.sin(an * 13 + u * 20)
    if (patch < -0.1) continue
    const lobe = lobeAt(u, an)
    const x = Math.cos(an) * halfWidth(u) * lobe, y = Math.sin(an) * backHeight(u) * lobe - 0.8, z = -giantHalf + u * giantLength
    const out = new Vector3(Math.cos(an) / halfWidth(u), Math.sin(an) / backHeight(u), 0).normalize()
    const tall = 5 + 26 * r() ** 3, ph = r() * 6.28, lean = (r() - 0.5) * 0.5, bulb = r() < 0.4
    const wide = tall * (bulb ? 0.1 : 0.2)
    const turn = r() * 3.14
    grid(9, 8, true, (s, v, o) => {
      const t = v * Math.PI * 2
      const w = bulb ? wide * (0.3 + 2 * Math.max(0, Math.sin(((s - 0.5) / 0.5) * Math.PI)) ** 0.6) : wide * (0.1 + 1.5 * Math.sin(Math.min(1, s * 0.93) * Math.PI * 0.86) ** 1.4 * s)
      const up = s * tall
      // Fans are thin blades with a frilled edge, each turned its own way.
      const a = Math.cos(t) * w * (bulb ? 1 : 1 + 0.18 * Math.sin(s * 9 + ph)), b = Math.sin(t) * w * (bulb ? 1 : 0.14)
      o.set(x + out.x * up + a * Math.cos(turn) - b * Math.sin(turn), y + out.y * up + lean * s * tall * 0.4 + (bulb ? 0 : -((a / wide) ** 2) * tall * 0.16 * s), z + a * Math.sin(turn) + b * Math.cos(turn) + lean * up)
    }, (s) => [3, s, ph, bulb ? 1 : 0], true)
  }

  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
  g.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 4))
  g.setIndex(new BufferAttribute(new Uint32Array(index), 1))
  return g
}
