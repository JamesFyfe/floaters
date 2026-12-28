import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AddEquation, CustomBlending, DoubleSide, GLSL3, Group, InstancedBufferAttribute, InstancedBufferGeometry, OneFactor, OneMinusSrcAlphaFactor, PlaneGeometry, ShaderMaterial, Vector2, Vector3 } from 'three'
import { mostHoles } from '../game/life/nets.ts'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'
import { after, air } from './air.ts'
import { meshBuilder } from './grid.ts'
import { nearLayer } from './Pipeline.tsx'
import { climberFragment, climberVertex, netFragment, netVertex, pathPoints } from './shaders/net.ts'

const climbers = 54

/** A round body, a small head and eight long legs. About one unit across. `aKind` x: 0 body, 1 leg. y: along the leg. z: which leg. */
function climberGeometry() {
  const { grid, build } = meshBuilder(), body = (r: number, y: number, z: number, long: number) =>
    grid(10, 12, true, (u, v, o) => { const t = Math.max(0.001, u * Math.PI), a = v * Math.PI * 2; o.set(Math.sin(t) * Math.cos(a) * r, Math.cos(t) * r * long + y, Math.sin(t) * Math.sin(a) * r * 0.8 + z) }, () => [0, 0, 0, 0], true)
  body(0.2, -0.12, 0.1, 1.35); body(0.11, 0.2, 0.1, 1)
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, a = 0.95 - (i >> 1) * 0.62
    grid(10, 5, true, (s, v, o) => {
      const t = v * Math.PI * 2, w = 0.026 * (1 - s * 0.7), out = s * 0.62
      o.set(side * (0.1 + Math.cos(a) * out) + Math.cos(t) * w * 0.5, 0.08 + Math.sin(a) * out + Math.cos(t) * w, 0.1 + Math.sin(s * Math.PI) * 0.24 - s * 0.12 + Math.sin(t) * w)
    }, (s) => [1, s, i, 0], true)
  }
  const g = new InstancedBufferGeometry(), r = rng(97)
  const one = build()
  for (const n of ['position', 'normal', 'aKind']) g.setAttribute(n, one.getAttribute(n))
  g.setIndex(one.getIndex())
  g.setAttribute('aWho', new InstancedBufferAttribute(Float32Array.from({ length: climbers * 4 }, r), 4))
  g.instanceCount = climbers
  return g
}

/** Nets strung across the canyons, and the Weavers that mend them. */
export function Nets() {
  const { plane, climber, looks } = useMemo(() => ({
    plane: new PlaneGeometry(2, 2, 40, 40), climber: climberGeometry(),
    looks: sim.nets.map((n) => {
      const own = {
        ...air, ...after, uClock: { value: 0 }, uR: { value: n.r }, uFurl: { value: 0 }, uSeed: { value: n.phase }, uHoles: { value: Array.from({ length: mostHoles }, () => new Vector3()) },
        uPath: { value: Array.from({ length: pathPoints }, () => new Vector2()) }, uWoven: { value: 0 },
      }
      const blend = { glslVersion: GLSL3, transparent: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor, premultipliedAlpha: true, uniforms: own } as const
      return {
        own, net: new ShaderMaterial({ ...blend, vertexShader: netVertex, fragmentShader: netFragment, side: DoubleSide, depthWrite: false }),
        climber: new ShaderMaterial({ ...blend, vertexShader: climberVertex, fragmentShader: climberFragment }),
      }
    }),
  }), [])
  const groups = useRef<(Group | null)[]>([])
  useFrame(() => {
    sim.nets.forEach((n, i) => {
      const o = groups.current[i], { own } = looks[i]
      if (!o) return
      const far = n.pos.distanceTo(sim.craft.pos)
      o.visible = far < 9000
      o.children[1].visible = far < 2600
      o.position.copy(n.pos); o.rotation.y = n.yaw
      own.uClock.value = sim.time; own.uR.value = n.r; own.uFurl.value = n.furl; own.uSeed.value = n.phase; own.uWoven.value = n.woven
      own.uHoles.value.forEach((h, k) => { const g = k < 3 ? n.gaps[k] : n.tears[k - 3]; if (g) h.set(g.x, g.y, g.r); else h.set(0, 0, 0) })
      if (n.path.length) own.uPath.value.forEach((p, k) => { const j = Math.min(n.path.length / 2 - 1, k); p.set(n.path[j * 2], n.path[j * 2 + 1]) })
    })
  })
  return (
    <>
      {sim.nets.map((_, i) => (
        <group key={i} ref={(o) => { groups.current[i] = o }}>
          <mesh geometry={plane} material={looks[i].net} frustumCulled={false} layers={nearLayer} renderOrder={1} />
          <mesh geometry={climber} material={looks[i].climber} frustumCulled={false} layers={nearLayer} renderOrder={2} />
        </group>
      ))}
    </>
  )
}
