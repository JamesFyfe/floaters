import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { BufferGeometry, DoubleSide, DynamicDrawUsage, GLSL3, InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix3, Matrix4, Mesh, Quaternion, ShaderMaterial, Vector3 } from 'three'
import { journeyTuning } from '../config/tuning.ts'
import { glowOf } from '../game/light.ts'
import { useGame } from '../state/store.ts'
import { sim } from '../game/sim.ts'
import { air, givingLight, craftUniform, linear, noiseTexture } from './air.ts'
import { Bolts } from './Bolts.tsx'
import { Company } from './Company.tsx'
import { makeDrifterGeometry } from './drifterGeometry.ts'
import { makeFlyerGeometry } from './flyerGeometry.ts'
import { Floaters } from './Floaters.tsx'
import { Lights } from './Lights.tsx'
import { Nets } from './Nets.tsx'
import { Veils } from './Veils.tsx'
import { makeGiantGeometry } from './giantGeometry.ts'
import { drifterFragment, drifterVertex, giantFragment, giantVertex } from './shaders/life.ts'
import { hunterFragment, hunterVertex } from './shaders/flyer.ts'

const turn = new Matrix4()
function giantMaterial(tint: string, dark = 0, shape = 0) {
  return new ShaderMaterial({
    glslVersion: GLSL3, vertexShader: giantVertex, fragmentShader: giantFragment, side: DoubleSide,
    uniforms: {
      ...air, uNoise: { value: noiseTexture() }, uClock: { value: 0 }, uGlow: { value: 0.5 }, uEye: { value: 1 }, uSang: { value: -1 }, uCalm: { value: 0.5 },
      uStill: { value: 0 }, uLantern: { value: 0 }, uAlarm: { value: 0 }, uFurl: { value: 0 }, uPale: { value: 0 }, uDark: { value: dark }, uOwn: { value: 0 }, uShape: { value: shape }, uLook: { value: new Vector3(0, 0, -1) }, uCraft: craftUniform,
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
  const materials = useMemo(() => sim.giants.map((g, i) => giantMaterial(g === sim.ember ? '#ffb751' : ['#5fe8d2', '#7ad0ff', '#66e6b4', '#a8c4ff'][i % 4])), [])
  const meshes = useRef<(Mesh | null)[]>([])
  useFrame(() => {
    const { changing } = useGame.getState().journey
    const lantern = glowOf() ** 2 + (givingLight() ? 1 : 0)
    sim.giants.forEach((g, i) => {
      const m = meshes.current[i]
      if (!m) return
      m.visible = !g.absent && g.pos.distanceTo(sim.craft.pos) < 30000
      m.position.copy(g.pos); m.quaternion.copy(g.quat); m.scale.setScalar(g.scale)
      const u = materials[i].uniforms
      u.uLantern.value = lantern
      u.uClock.value = sim.time + g.phase
      u.uGlow.value = g.glow; u.uEye.value = g.eye * blink(sim.time + g.phase * 5.3); u.uSang.value = g.sang; u.uCalm.value = g.awake && g.roll === 0 && g.spin === 0 && g.doing !== 'fall' ? g.mood : 0
      const asleep = Math.min(1, g.roll / 2.2)
      u.uFurl.value = asleep * asleep * (3 - 2 * asleep)
      u.uPale.value = g.roll > 0 ? 0.85 * u.uFurl.value : g.doing === 'fall' ? Math.min(0.4, sim.fall.t * 0.004) : 0
      u.uAlarm.value = Math.max(Math.max(0, 0.32 - g.mood) * 3, g.fear * 0.6)
      u.uStill.value = g.still ? 1 : 0
      if (g.still) {
        u.uClock.value *= 0.24
        u.uFurl.value = 1
        u.uEye.value = u.uCalm.value = u.uAlarm.value = u.uPale.value = 0
        u.uSang.value = -1
        u.uGlow.value = (0.065 + 0.74 * Math.min(1, changing.given / journeyTuning.ember)) * (0.72 + 0.28 * Math.sin(sim.time * 0.95))
      }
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
      m.visible = sim.craft.pos.y < -2000
      m.position.copy(l.pos); m.quaternion.copy(l.quat); m.scale.setScalar(l.scale)
      const u = materials[i].uniforms
      u.uClock.value = sim.time * 1.6 + l.phase; u.uGlow.value = 1.9 * l.glow; u.uSang.value = l.lit > 0 ? (1.6 - l.lit + 1.6) * 2.4 % 7 : (sim.time * 0.5 + i) % 9; u.uScale.value = l.scale
      u.uTurn.value.setFromMatrix4(turn.makeRotationFromQuaternion(l.quat))
    })
    const b = below.current
    if (b) {
      b.visible = sim.craft.pos.y < -5500 && (sim.flash.power > 0.01 || sim.below.risen > 0.02)
      b.position.copy(sim.below.pos); b.rotation.y = sim.below.yaw
      shape.uniforms.uOwn.value = 0.16 * Math.min(1, sim.below.risen * 2) * (0.6 + 0.4 * Math.sin(sim.time * 0.9))
      shape.uniforms.uClock.value = sim.time * 0.3
    }
  })
  return (
    <>
      {sim.lamps.map((_, i) => <mesh key={i} ref={(m) => { meshes.current[i] = m }} geometry={geometry} material={materials[i]} frustumCulled={false} />)}
      <mesh ref={below} geometry={geometry} material={shape} scale={6} frustumCulled={false} />
    </>
  )
}

const m4 = new Matrix4(), q = new Quaternion(), tumble = new Quaternion(), s = new Vector3(), up = new Vector3(0, 1, 0), v = new Vector3()

function Drifters() {
  const ref = useRef<InstancedMesh>(null)
  const { geometry, material, life, drag } = useMemo(() => {
    const geometry = makeDrifterGeometry(new BufferGeometry())
    const life = new InstancedBufferAttribute(new Float32Array(sim.drifters.length * 3), 3).setUsage(DynamicDrawUsage)
    const drag = new InstancedBufferAttribute(new Float32Array(sim.drifters.length * 3), 3).setUsage(DynamicDrawUsage)
    geometry.setAttribute('aLife', life)
    geometry.setAttribute('aDrag', drag)
    const material = new ShaderMaterial({ glslVersion: GLSL3, vertexShader: drifterVertex, fragmentShader: drifterFragment, side: DoubleSide, uniforms: { ...air, uNoise: { value: noiseTexture() }, uClock: { value: 0 } } })
    return { geometry, material, life, drag }
  }, [])
  // How each is moving as its tentacles feel it: a little late.
  const felt = useMemo(() => sim.drifters.map((d) => d.vel.clone()), [])
  useFrame((_, dt) => {
    material.uniforms.uClock.value = sim.time
    sim.drifters.forEach((d, i) => {
      v.copy(d.vel).multiplyScalar(0.004).add(up).normalize()
      q.setFromUnitVectors(up, v)
      if (d.flip > 0 && d.flip < 1) q.premultiply(tumble.setFromAxisAngle(v.copy(d.vel).normalize(), d.flip * d.flip * (3 - 2 * d.flip) * Math.PI * 2))
      ref.current?.setMatrixAt(i, m4.compose(d.pos, q, s.setScalar(d.alive ? d.size * d.grown : 0)))
      life.setXYZ(i, d.phase, d.size, d.glow)
      felt[i].lerp(d.vel, 1 - Math.exp(-dt * 1.8))
      v.copy(felt[i]).multiplyScalar(0.008).clampLength(0, 0.55).applyQuaternion(q.invert())
      drag.setXYZ(i, v.x, v.y, v.z)
    })
    life.needsUpdate = drag.needsUpdate = true
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, sim.drifters.length]} frustumCulled={false} />
}

function hunterGeometry() {
  const g = makeFlyerGeometry(true)
  g.setAttribute('aPhase', new InstancedBufferAttribute(new Float32Array(sim.hunters.length * 3), 3).setUsage(DynamicDrawUsage))
  g.setAttribute('aMood', new InstancedBufferAttribute(new Float32Array(sim.hunters.length * 4), 4).setUsage(DynamicDrawUsage))
  return g
}
function Hunters() {
  const ref = useRef<InstancedMesh>(null)
  const geometry = useMemo(hunterGeometry, [])
  const material = useMemo(() => new ShaderMaterial({ glslVersion: GLSL3, vertexShader: hunterVertex, fragmentShader: hunterFragment, side: DoubleSide, uniforms: { ...air, uClock: { value: 0 } } }), [])
  useLayoutEffect(() => () => { geometry.dispose(); material.dispose() }, [geometry, material])
  const beats = useMemo(() => sim.hunters.map((h) => h.phase), [])
  const moods = useMemo(() => sim.hunters.map(() => ({ heading: 0, turn: 0, gape: 0, claws: 0, tuck: 0 })), [])
  useFrame((_, dt) => {
    material.uniforms.uClock.value = sim.time
    const life = geometry.getAttribute('aPhase') as InstancedBufferAttribute, mood = geometry.getAttribute('aMood') as InstancedBufferAttribute
    const { mode, prey } = sim.hunt, step = Math.min(dt, 0.1)
    const quarry = mode === 'strike' ? sim.drifters[prey]?.pos : mode === 'chase' ? sim.craft.pos : undefined
    sim.hunters.forEach((h, i) => {
      // The body says what it is about to do: it turns its head first, and opens jaw and claws as it closes.
      const m = moods[i], speed = h.vel.length(), heading = Math.atan2(h.vel.x, -h.vel.z)
      const swing = MathUtils.euclideanModulo(heading - m.heading + Math.PI, Math.PI * 2) - Math.PI
      m.heading = heading
      const near = quarry ? MathUtils.smoothstep(420 - h.pos.distanceTo(quarry), 0, 300) : 0
      m.turn = MathUtils.damp(m.turn, step > 0.001 && speed > 20 ? MathUtils.clamp((swing / step) * 1.4, -1, 1) : 0, 3, step)
      m.gape = MathUtils.damp(m.gape, h.carry > 0.5 ? 0.1 : Math.max(near, mode === 'mourn' || mode === 'stalk' ? Math.max(0, Math.sin(sim.time * 0.9 + i * 2.1) * 4 - 3.2) : 0), 6, step)
      m.claws = MathUtils.damp(m.claws, Math.max(near, h.carry), 4, step)
      m.tuck = MathUtils.damp(m.tuck, MathUtils.smoothstep(-h.vel.y / Math.max(speed, 1), 0.35, 0.8) * MathUtils.smoothstep(speed, 60, 140), 2.5, step)
      mood.setXYZW(i, m.turn, m.gape, m.claws, m.tuck)
      beats[i] += Math.min(dt, 0.1) * (1.1 + 2.6 * h.beat)
      life.setXYZ(i, beats[i], Math.min(1, 0.15 + h.beat), h.carry)
      ref.current?.setMatrixAt(i, m4.compose(h.pos, h.quat, s.setScalar(1)))
    })
    life.needsUpdate = mood.needsUpdate = true
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={ref} args={[geometry, material, sim.hunters.length]} frustumCulled={false} />
}

export function Creatures() {
  return <><Floaters /><Giants /><Company /><Bolts /><Drifters /><Hunters /><Deep /><Veils /><Nets /><Lights /></>
}
