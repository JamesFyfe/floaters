import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, DynamicDrawUsage, GLSL3, ShaderMaterial, Vector3 } from 'three'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'

/** Most pieces of lightning on screen at once. */
const most = 1400

const vertex = /* glsl */ `
in vec3 aNext; in vec3 aWay;   // the piece's other end; which side, how thick, how bright
out float vSide; out float vBright;
void main() {
  vec4 a = modelViewMatrix * vec4(position, 1.), b = modelViewMatrix * vec4(aNext, 1.);
  vec2 along = b.xy / max(-b.z, 1.) - a.xy / max(-a.z, 1.);
  vec2 out_ = normalize(vec2(-along.y, along.x) + 1e-6);
  // Never thinner than the eye can follow, however far off.
  a.xy += out_ * aWay.x * max(aWay.y, -a.z * .0042 * (.3 + aWay.z)) * 3.4;
  vSide = aWay.x; vBright = aWay.z;
  gl_Position = projectionMatrix * a;
}
`
const fragment = /* glsl */ `
precision highp float;
in float vSide; in float vBright;
out vec4 outColor;
uniform float uPower;
void main() {
  float s = abs(vSide);
  float core = smoothstep(.36, .14, s), halo = pow(max(0., 1. - s), 2.2);
  outColor = vec4((vec3(1., .97, 1.12) * core * 26. + vec3(.42, .36, 1.15) * halo * 3.2) * uPower * vBright, 0.);
}
`

/** Branching lightning, grown anew for each strike. */
export function Bolts() {
  const { geometry, material, pos, next, way } = useMemo(() => {
    const pos = new Float32Array(most * 12), next = new Float32Array(most * 12), way = new Float32Array(most * 12)
    const index = new Uint32Array(most * 6)
    for (let i = 0; i < most; i++) index.set([0, 1, 2, 2, 1, 3].map((k) => i * 4 + k), i * 6)
    const geometry = new BufferGeometry()
    for (const [name, a] of [['position', pos], ['aNext', next], ['aWay', way]] as const) geometry.setAttribute(name, new BufferAttribute(a, 3).setUsage(DynamicDrawUsage))
    geometry.setIndex(new BufferAttribute(index, 1))
    geometry.setDrawRange(0, 0)
    const material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, side: DoubleSide, uniforms: { uPower: { value: 0 } } })
    return { geometry, material, pos, next, way }
  }, [])
  const state = useMemo(() => ({ seed: 1, flicker: 0, n: 0 }), [])

  useFrame(() => {
    const { flash } = sim
    if (flash.flicker > state.flicker) {
      const r = rng(++state.seed)
      state.n = 0
      const piece = (a: Vector3, b: Vector3, thick: number, bright: number) => {
        if (state.n >= most) return
        const o = state.n++ * 12
        // Each piece is four corners; the far pair point back so their sideways step agrees.
        for (let k = 0; k < 4; k++) {
          const at = k < 2 ? a : b, side = k % 2 ? 1 : -1
          pos.set([at.x, at.y, at.z], o + k * 3)
          next.set(k < 2 ? [b.x, b.y, b.z] : [2 * b.x - a.x, 2 * b.y - a.y, 2 * b.z - a.z], o + k * 3)
          way.set([side, thick, bright], o + k * 3)
        }
      }
      const grow = (from: Vector3, dir: Vector3, long: number, thick: number, bright: number, depth: number) => {
        const p = from.clone(), d = dir.clone().normalize(), aim = d.clone()
        const steps = Math.max(5, Math.round(long / 62))
        for (let i = 0; i < steps; i++) {
          const f = i / steps
          d.lerp(aim, 0.28).add(new Vector3(r() - 0.5, (r() - 0.5) * 0.7, r() - 0.5).multiplyScalar(1.15)).normalize()
          const q = p.clone().addScaledVector(d, (long / steps) * (0.6 + 0.8 * r()))
          piece(p, q, thick * (1 - f * 0.6), bright * (1 - f * 0.45))
          if (depth < 3 && r() < (depth ? 0.13 : 0.3)) {
            const side = new Vector3(r() - 0.5, -0.25 - r() * 0.35, r() - 0.5).normalize()
            grow(q, side.addScaledVector(aim, 0.35), long * (0.22 + 0.3 * r()) * (1 - f * 0.4), thick * 0.45, bright * 0.5, depth + 1)
          }
          p.copy(q)
        }
      }
      // From high in the cloud down past the middle of the flash.
      const top = new Vector3(flash.x + (r() - 0.5) * 500, flash.y + 1100, flash.z + (r() - 0.5) * 500)
      grow(top, new Vector3(flash.x, flash.y - 900, flash.z).sub(top), 2100, 5, 1, 0)
      for (const name of ['position', 'aNext', 'aWay']) geometry.getAttribute(name).needsUpdate = true
      geometry.setDrawRange(0, state.n * 6)
    }
    state.flicker = flash.flicker
    material.uniforms.uPower.value = flash.power
  })
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={3} />
}
