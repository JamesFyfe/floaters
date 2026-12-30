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

/**
 * A lantern of an abdomen, a small chest with eyes, and eight jointed legs. About one and a half units across, head toward +y.
 * `aKind` x: 0 body, 1 leg, 2 eye. y: along the leg. z: which leg. w: which side.
 */
function climberGeometry() {
  const { grid, build } = meshBuilder(), body = (r: number, y: number, z: number, long: number, kind = 0, x = 0, nu = 12, nv = 14) =>
    grid(nu, nv, true, (u, v, o) => {
      const t = 0.01 + u * (Math.PI - 0.02), a = v * Math.PI * 2
      // Fullest behind the middle, with a shallow waist of ridges.
      const w = Math.sin(t) ** 0.85 * (1 + (kind ? 0 : 0.18 * Math.cos(t) * -1 + 0.03 * Math.cos(t * 14)))
      o.set(x + w * Math.cos(a) * r, Math.cos(t) * r * long + y, w * Math.sin(a) * r * 0.85 + z)
    }, () => [kind, 0, 0, 0], true)
  body(0.20, -0.27, 0.17, 1.45); body(0.105, 0.10, 0.13, 1.25)
  for (const [x, y, z, r] of [[0.034, 0.215, 0.165, 0.024], [0.066, 0.185, 0.175, 0.016], [0.022, 0.190, 0.205, 0.013]]) for (const side of [1, -1]) body(r, y, z, 1, 2, side * x, 6, 8)
  const hip = new Vector3(), knee = new Vector3(), foot = new Vector3(), at = new Vector3()
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, pair = i >> 1, a = [1.12, 0.38, -0.30, -1.0][pair], long = [0.78, 0.60, 0.60, 0.80][pair]
    hip.set(side * 0.08, 0.17 - pair * 0.055, 0.13)
    foot.set(hip.x + side * Math.cos(a) * long, hip.y + Math.sin(a) * long, 0)
    knee.lerpVectors(hip, foot, 0.46).setZ(0.36)
    grid(16, 5, true, (s, v, o) => {
      // Up to the knee, then down and out to the strand.
      const t = v * Math.PI * 2, k = s < 0.45 ? s / 0.45 : (s - 0.45) / 0.55
      if (s < 0.45) at.lerpVectors(hip, knee, k); else at.lerpVectors(knee, foot, k)
      const w = (0.030 * (1 - s) + 0.007) * (1 + 0.45 * Math.exp(-(((s - 0.45) / 0.05) ** 2)))
      o.set(at.x - Math.sin(a) * Math.cos(t) * w * side, at.y + Math.cos(a) * Math.cos(t) * w, at.z + Math.sin(t) * w)
    }, (s) => [1, s, i, side], side > 0)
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
