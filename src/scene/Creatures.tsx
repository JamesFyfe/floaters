import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, DoubleSide, GLSL3, InstancedBufferAttribute, InstancedMesh, LatheGeometry, Matrix3, Matrix4, Mesh, Quaternion, ShaderMaterial, SplineCurve, Vector2, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { sim } from '../game/sim.ts'
import { air, craftUniform, linear, noiseTexture } from './air.ts'
import { Company } from './Company.tsx'
import { makeGiantGeometry } from './giantGeometry.ts'
import { drifterFragment, drifterVertex, giantFragment, giantVertex, hunterFragment, hunterVertex } from './shaders/life.ts'

const turn = new Matrix4()
function giantMaterial(tint: string, dark = 0, shape = 0) {
  return new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: giantVertex, fragmentShader: giantFragment, side: DoubleSide,
    uniforms: {
      ...air, uNoise: { value: noiseTexture() }, uClock: { value: 0 }, uGlow: { value: 0.5 }, uEye: { value: 1 }, uSang: { value: -1 }, uCalm: { value: 0.5 },
      uAlarm: { value: 0 }, uFurl: { value: 0 }, uPale: { value: 0 }, uDark: { value: dark }, uShape: { value: shape }, uLook: { value: new Vector3(0, 0, -1) }, uCraft: craftUniform,
      uGlowTint: { value: linear(tint) }, uScale: { value: 1 }, uTurn: { value: new Matrix3() },
    },
  })
}

/** 1 with the eye open. A slow blink every nine seconds or so, and sometimes two. */
const blink = (t: number) => {
  const n = Math.floor(t / 9), at = (t % 9) - 2 - (n * 2.7) % 4
  const shut = (x: number) => Math.exp(-((x / 0.16) ** 4))
  return 1 - Math.max(shut(at), n % 3 === 0 ? shut(at - 0.7) : 0)
}

function Giants() {
  const geometry = useMemo(() => makeGiantGeometry(1), [])
  const materials = useMemo(() => sim.giants.map((_, i) => giantMaterial(['#5fe8d2', '#7ad0ff', '#66e6b4', '#a8c4ff'][i % 4])), [])
  const meshes = useRef<(Mesh | null)[]>([])
  useFrame(() => {
    sim.giants.forEach((g, i) => {
      const m = meshes.current[i]
      if (!m) return
      m.visible = g.pos.distanceTo(sim.craft.pos) < 30000
      m.position.copy(g.pos); m.quaternion.copy(g.quat); m.scale.setScalar(g.scale)
      const u = materials[i].uniforms
      u.uClock.value = sim.time + g.phase
      u.uGlow.value = g.glow; u.uEye.value = g.eye * blink(sim.time + g.phase * 5.3); u.uSang.value = g.sang; u.uCalm.value = g.awake && g.roll === 0 ? g.mood : 0
      const asleep = Math.min(1, g.roll / 2.2)
      u.uFurl.value = asleep * asleep * (3 - 2 * asleep)
      u.uPale.value = g.roll > 0 ? 0.85 * u.uFurl.value : 0
      u.uAlarm.value = Math.max(0, 0.32 - g.mood) * 3
      u.uLook.value.copy(g.look); u.uScale.value = g.scale
      u.uTurn.value.setFromMatrix4(turn.makeRotationFromQuaternion(g.quat))
    })
  })
  return <>{sim.giants.map((_, i) => <mesh key={i} ref={(m) => { meshes.current[i] = m }} geometry={geometry} material={materials[i]} frustumCulled={false} />)}</>
}

function Deep() {
  const geometry = useMemo(() => makeGiantGeometry(0.5), [])
  const materials = useMemo(() => sim.lamps.map(() => giantMaterial('#3d8bff', 1)), [])
  const shape = useMemo(() => giantMaterial('#3d8bff', 1, 1), [])
  const meshes = useRef<(Mesh | null)[]>([])
  const below = useRef<Mesh>(null)
  useFrame(() => {
    sim.lamps.forEach((l, i) => {
      const m = meshes.current[i]
      if (!m) return
      m.visible = sim.craft.pos.y < -2500
      m.position.copy(l.pos); m.quaternion.copy(l.quat); m.scale.setScalar(l.scale)
      const u = materials[i].uniforms
      u.uClock.value = sim.time * 1.6 + l.phase; u.uGlow.value = 1.6; u.uSang.value = (sim.time * 0.8 + i * 2) % 7; u.uScale.value = l.scale
      u.uTurn.value.setFromMatrix4(turn.makeRotationFromQuaternion(l.quat))
    })
    const b = below.current
    if (b) {
      b.visible = sim.craft.pos.y < -5500 && sim.flash.power > 0.01
      b.position.copy(sim.below.pos)
      shape.uniforms.uClock.value = sim.time * 0.3
    }
  })
  return (
    <>
      {sim.lamps.map((_, i) => <mesh key={i} ref={(m) => { meshes.current[i] = m }} geometry={geometry} material={materials[i]} frustumCulled={false} />)}
      <mesh ref={below} geometry={geometry} material={shape} scale={6} rotation={[0, 1.1, 0]} frustumCulled={false} />
    </>
  )
}

const m4 = new Matrix4(), q = new Quaternion(), tumble = new Quaternion(), s = new Vector3(), up = new Vector3(0, 1, 0), v = new Vector3()

function Drifters() {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material, life } = useMemo(() => {
    const bell = new LatheGeometry(new SplineCurve([[0, 1], [0.36, 0.95], [0.68, 0.74], [0.9, 0.4], [0.98, 0.05], [0.86, -0.24], [0.6, -0.36], [0.46, -0.3], [0.3, -0.12], [0, 0]].map(([x, y]) => new Vector2(x, y))).getPoints(44), 72)
    const parts: BufferGeometry[] = [bell]
    for (let i = 0; i < 13; i++) {
      const a = (i / 13) * Math.PI * 2, long = 1.3 + (i % 3) * 0.7
      const t = new LatheGeometry(Array.from({ length: 25 }, (_, k) => new Vector2(0.02 * (1 - k / 25) + 0.003, -0.3 - (k / 24) * long)), 7)
      t.translate(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55)
      parts.push(t)
    }
    const geometry = mergeGeometries(parts)!
    const life = new InstancedBufferAttribute(new Float32Array(sim.drifters.length * 3), 3)
    geometry.setAttribute('aLife', life)
    const material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: drifterVertex, fragmentShader: drifterFragment, side: DoubleSide, uniforms: { ...air, uClock: { value: 0 } } })
    return { geometry, material, life }
  }, [])
  useFrame(() => {
    material.uniforms.uClock.value = sim.time
    sim.drifters.forEach((d, i) => {
      v.copy(d.vel).multiplyScalar(0.004).add(up).normalize()
      q.setFromUnitVectors(up, v)
      if (d.flip > 0 && d.flip < 1) q.premultiply(tumble.setFromAxisAngle(v.copy(d.vel).normalize(), d.flip * d.flip * (3 - 2 * d.flip) * Math.PI * 2))
      ref.current?.setMatrixAt(i, m4.compose(d.pos, q, s.setScalar(d.size)))
      life.setXYZ(i, d.phase, d.size, d.glow)
    })
    life.needsUpdate = true
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, sim.drifters.length]} frustumCulled={false} />
}

function hunterGeometry() {
  // A folded dart: a lozenge of skin from nose to tail with a ridge along the middle.
  const nu = 36, nv = 24, pos: number[] = [], index: number[] = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
    const u = i / nu, a = (j / nv) * Math.PI * 2
    const w = 22 * Math.pow(Math.sin(Math.PI * Math.pow(u, 1.5)), 0.9) + 0.4 + 2.4 * Math.sin(Math.PI * Math.min(1, u * 2))
    const c = Math.cos(a), t = (3.6 * Math.sin(Math.PI * Math.pow(u, 0.6)) + 0.2) * Math.pow(1 - Math.abs(c), 1.3)
    pos.push(c * w, Math.sign(Math.sin(a)) * t, -30 + u * 62 + Math.abs(c) * w * 0.35)
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const k = i * (nv + 1) + j
    index.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setIndex(index)
  g.computeVertexNormals()
  g.setAttribute('aPhase', new InstancedBufferAttribute(Float32Array.from(sim.hunters, (h) => h.phase), 1))
  return g
}
function Hunters() {
  const ref = useRef<InstancedMesh>(null)
  const geometry = useMemo(hunterGeometry, [])
  const material = useMemo(() => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: hunterVertex, fragmentShader: hunterFragment, side: DoubleSide, uniforms: { ...air, uClock: { value: 0 } } }), [])
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  useFrame(() => {
    material.uniforms.uClock.value = sim.time
    sim.hunters.forEach((h, i) => ref.current?.setMatrixAt(i, m4.compose(h.pos, h.quat, s.setScalar(1))))
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, sim.hunters.length]} frustumCulled={false} />
}

export function Creatures() {
  return <><Giants /><Company /><Drifters /><Hunters /><Deep /></>
}
