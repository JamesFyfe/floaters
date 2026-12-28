import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, GLSL3, Mesh, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4 } from 'three'
import { sim } from '../game/sim.ts'
import { after, air, noiseTexture } from './air.ts'
import { nearLayer } from './Pipeline.tsx'
import { veilFragment, veilVertex } from './shaders/veil.ts'

function sheet(nu: number, nv: number) {
  const g = new BufferGeometry(), pos: number[] = [], index: number[] = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) pos.push(i / nu, j / nv, 0)
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const q = i * (nv + 1) + j; index.push(q, q + nv + 1, q + 1, q + 1, q + nv + 1, q + nv + 2) }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(index)
  return g
}
const v = new Vector3(), up = new Vector3(0, 1, 0)

/** The living curtains of the high haze. Drawn after the clouds, because you see through them. */
export function Veils() {
  const { geometry, looks } = useMemo(() => ({
    geometry: sheet(220, 36),
    looks: sim.veils.map((w) => new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: veilVertex, fragmentShader: veilFragment, side: DoubleSide, transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      uniforms: {
        ...air, ...after, uNoise: { value: noiseTexture() }, uClock: { value: 0 }, uLong: { value: w.long }, uTall: { value: w.tall }, uFurl: { value: 0 }, uPhase: { value: w.phase },
        uYou: { value: new Vector3() }, uTouch: { value: new Vector4(0, 0, 0, 99) }, uLined: { value: 0 },
      },
    })),
  }), [])
  const meshes = useRef<(Mesh | null)[]>([])
  useFrame(() => {
    sim.veils.forEach((w, i) => {
      const m = meshes.current[i], u = looks[i].uniforms
      if (!m) return
      m.visible = w.pos.distanceTo(sim.craft.pos) < 17000
      m.position.copy(w.pos); m.rotation.y = w.yaw
      const mine = (p: Vector3) => v.copy(p).sub(w.pos).applyAxisAngle(up, -w.yaw)
      u.uClock.value = sim.time + w.phase; u.uLong.value = w.long; u.uTall.value = w.tall; u.uFurl.value = w.furl
      u.uYou.value.copy(mine(sim.craft.pos))
      mine(w.touchAt); u.uTouch.value.set(v.x, v.y, v.z, w.touched)
      u.uLined.value = w.side ? Math.min(1, sim.corridor * 6) : 0
    })
  })
  return <>{sim.veils.map((_, i) => <mesh key={i} ref={(m) => { meshes.current[i] = m }} geometry={geometry} material={looks[i]} frustumCulled={false} layers={nearLayer} renderOrder={1} />)}</>
}
