import { BufferAttribute, BufferGeometry, Vector3 } from 'three'

/** Builds one mesh out of many bent sheets and tubes. `tag` gives each corner four numbers for the shader. */
export function meshBuilder() {
  const pos: number[] = [], nor: number[] = [], kind: number[] = [], index: number[] = []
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
      // Wound so that the side the normal points to is the front.
      if (flip) index.push(q, q + 1, q + w, q + 1, q + w + 1, q + w)
      else index.push(q, q + w, q + 1, q + 1, q + w, q + w + 1)
    }
  }
  function build(into = new BufferGeometry()) {
    into.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
    into.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3))
    into.setAttribute('aKind', new BufferAttribute(new Float32Array(kind), 4))
    into.setIndex(new BufferAttribute(new Uint32Array(index), 1))
    return into
  }
  return { grid, build }
}
