import { useFrame } from '@react-three/fiber'
import { useMemo, useRef } from 'react'
import { AddEquation, BufferAttribute, BufferGeometry, CustomBlending, DoubleSide, GLSL3, Group, InstancedBufferAttribute, InstancedBufferGeometry, Matrix3, OneFactor, OneMinusSrcAlphaFactor, ShaderMaterial } from 'three'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'
import { air, noiseTexture } from './air.ts'
import { makeFloaterGeometry, makeFlyerGeometry } from './floaterGeometry.ts'
import { floaterFragment, floaterVertex, flyerFragment, flyerVertex, speckFragment, speckVertex } from './shaders/floater.ts'

const flyers = 18, specks = 1500

/** The great balloons, with the flyers and golden specks that live round them. */
export function Floaters() {
  const { body, flyer, speck, looks } = useMemo(() => {
    const r = rng(61)
    const flyer = new InstancedBufferGeometry()
    const one = makeFlyerGeometry()
    for (const name of ['position', 'normal', 'aKind']) flyer.setAttribute(name, one.getAttribute(name))
    flyer.setIndex(one.getIndex())
    const birds: number[] = []
    for (let i = 0; i < flyers; i++) birds.push(r(), r(), r(), 30 + 52 * r() * r())
    flyer.setAttribute('aBird', new InstancedBufferAttribute(new Float32Array(birds), 4))
    flyer.instanceCount = flyers
    const speck = new BufferGeometry()
    speck.setAttribute('position', new BufferAttribute(new Float32Array(specks * 3), 3))
    speck.setAttribute('aSeed', new BufferAttribute(Float32Array.from({ length: specks * 4 }, r), 4))
    const looks = sim.floaters.map((f, i) => {
      const own = { uClock: { value: 0 }, uSize: { value: f.r }, uPx: { value: 1 }, uHue: { value: (i * 0.37) % 1 }, uTurn: { value: new Matrix3() } }
      return {
        own,
        body: new ShaderMaterial({ glslVersion: GLSL3, vertexShader: floaterVertex, fragmentShader: floaterFragment, uniforms: { ...air, ...own, uNoise: { value: noiseTexture() } } }),
        flyer: new ShaderMaterial({ glslVersion: GLSL3, vertexShader: flyerVertex, fragmentShader: flyerFragment, side: DoubleSide, uniforms: { ...air, ...own } }),
        speck: new ShaderMaterial({
          glslVersion: GLSL3, vertexShader: speckVertex, fragmentShader: speckFragment, transparent: true, depthWrite: false, uniforms: { ...air, ...own },
          blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor,
        }),
      }
    })
    return { body: makeFloaterGeometry(), flyer, speck, looks }
  }, [])
  const groups = useRef<(Group | null)[]>([])
  useFrame(({ gl }) => {
    sim.floaters.forEach((f, i) => {
      const o = groups.current[i]
      if (!o) return
      const far = f.pos.distanceTo(sim.craft.pos), { own } = looks[i]
      o.visible = far < 26000
      o.position.copy(f.pos)
      const [bag, birds, gold] = o.children
      bag.scale.setScalar(f.r)
      bag.rotation.set(Math.sin(sim.time * 0.11 + f.phase) * 0.05, f.yaw + sim.time * 0.004, Math.cos(sim.time * 0.09 + f.phase) * 0.05)
      bag.updateMatrix()
      own.uTurn.value.setFromMatrix4(bag.matrix).multiplyScalar(1 / f.r)
      birds.visible = far < 9000
      gold.visible = far < 9000
      own.uClock.value = sim.time + f.phase
      own.uPx.value = gl.getPixelRatio() * sim.renderScale
    })
  })
  return (
    <>
      {sim.floaters.map((_, i) => (
        <group key={i} ref={(o) => { groups.current[i] = o }}>
          <mesh geometry={body} material={looks[i].body} frustumCulled={false} />
          <mesh geometry={flyer} material={looks[i].flyer} frustumCulled={false} />
          <points geometry={speck} material={looks[i].speck} frustumCulled={false} renderOrder={2} />
        </group>
      ))}
    </>
  )
}
