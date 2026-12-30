import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AddEquation, BufferAttribute, CustomBlending, DoubleSide, GLSL3, Group, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial, Vector3, Vector4 } from 'three'
import { backHeight, giantHalf, giantLength } from '../game/giantShape.ts'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'
import { air, linear, noiseTexture } from './air.ts'
import { breathFragment, breathVertex, skimmerFragment, skimmerVertex } from './shaders/company.ts'

const v = new Vector3(), up = new Vector3(0, 1, 0)
const flocks = 7, each = 34, puffs = 30
const ventU = 0.125

function skimmerGeometry() {
  const g = new InstancedBufferGeometry()
  // Swept wings either side of a slim body, with a forked tail. Half a span is 1.
  const half = [[0, 0.06, -0.42], [0.34, 0.02, -0.22], [1, 0, 0.3], [0.4, 0, 0.12], [0.1, 0.02, 0.22], [0.16, 0, 0.72], [0, 0.03, 0.46]]
  const pos: number[] = [], index: number[] = []
  for (const side of [1, -1]) {
    const b = pos.length / 3
    for (const [x, y, z] of half) pos.push(x * side, y, z)
    for (const [a, c, d] of [[0, 1, 4], [1, 3, 4], [1, 2, 3], [0, 4, 6], [4, 5, 6]]) index.push(b + a, b + c, b + d)
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(index)
  const r = rng(41), birds: number[] = []
  for (let f = 0; f < flocks; f++) for (let i = 0; i < each; i++) birds.push(f, r(), r(), 7 + 8 * r() * r())
  g.setAttribute('aBird', new InstancedBufferAttribute(new Float32Array(birds), 4))
  g.instanceCount = flocks * each
  return g
}
function breathGeometry() {
  const g = new InstancedBufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const r = rng(43)
  g.setAttribute('aPuff', new InstancedBufferAttribute(Float32Array.from({ length: puffs * 3 }, r), 3))
  g.instanceCount = puffs
  return g
}

/** What lives round each Giant, and her breath. */
export function Company() {
  const { birds, breath, birdLooks, breathLooks } = useMemo(() => ({
    birds: skimmerGeometry(), breath: breathGeometry(),
    birdLooks: sim.giants.map(() => new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: skimmerVertex, fragmentShader: skimmerFragment, side: DoubleSide,
      uniforms: { ...air, uClock: { value: 0 }, uScale: { value: 1 }, uBody: { value: 0 }, uBurst: { value: 0 }, uSettle: { value: 0 }, uJoin: { value: new Vector4() }, uGather: { value: new Vector4() }, uGlowTint: { value: linear('#7ff0dc') } },
    })),
    breathLooks: sim.giants.map(() => new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: breathVertex, fragmentShader: breathFragment, transparent: true, depthWrite: false,
      blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true,
      uniforms: { ...air, uNoise: { value: noiseTexture() }, uClock: { value: 0 }, uAwake: { value: 1 }, uVent: { value: new Vector3(0, backHeight(ventU) * 0.98, -giantHalf + ventU * giantLength) } },
    })),
  }), [])
  const groups = useRef<(Group | null)[]>([])
  useFrame(() => {
    sim.giants.forEach((g, i) => {
      const o = groups.current[i]
      if (!o) return
      const far = g.pos.distanceTo(sim.craft.pos)
      o.visible = far < 16000 && !g.absent && !g.still
      if (!o.visible) return
      o.position.copy(g.pos); o.scale.setScalar(g.scale)
      o.children[0].rotation.y = g.yaw
      o.children[1].quaternion.copy(g.quat)
      o.children[1].visible = g.roll === 0 && g.spin === 0 && g.doing !== 'fall'
      birdLooks[i].uniforms.uClock.value = sim.time + g.phase * 9
      const u = birdLooks[i].uniforms
      u.uScale.value = g.scale; u.uBody.value = sim.time + g.phase
      u.uBurst.value = g.burst; u.uSettle.value = g.settle
      // The aircraft, and the middle of the sunset flock, as seen from her.
      v.copy(sim.craft.pos).sub(g.pos).applyAxisAngle(up, -g.yaw).divideScalar(g.scale)
      u.uJoin.value.set(v.x, v.y, v.z, sim.dock ? 0 : g.join)
      const lead = sim.giants[g.orbit ? 4 : 0]
      v.copy(lead.pos).sub(g.pos); v.y += 1250
      if (v.length() < 9000) { v.applyAxisAngle(up, -g.yaw).divideScalar(g.scale); u.uGather.value.set(v.x, v.y, v.z, g.gather) } else u.uGather.value.w = 0
      breathLooks[i].uniforms.uClock.value = sim.time + g.phase
    })
  })
  return (
    <>
      {sim.giants.map((_, i) => (
        <group key={i} ref={(o) => { groups.current[i] = o }}>
          <mesh geometry={birds} material={birdLooks[i]} frustumCulled={false} />
          <mesh geometry={breath} material={breathLooks[i]} frustumCulled={false} renderOrder={2} />
        </group>
      ))}
    </>
  )
}
