import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, DynamicDrawUsage, GLSL3, ShaderMaterial, Vector3 } from 'three'
import { sparks } from '../game/life/world.ts'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'
import { after, air } from './air.ts'
import { nearLayer } from './Pipeline.tsx'
import { cityVertex, lightFragment, sparkVertex } from './shaders/lights.ts'

const lamps = 260, dots = 9

/** Loose lights: sparks of every kind, the city of Lamps, and the lamp on your own nose. */
export function Lights() {
  const { loose, looseMat, city, cityMat, nose, noseMat, look } = useMemo(() => {
    const at = (a: Float32Array, n = 3) => new BufferAttribute(a, n).setUsage(DynamicDrawUsage)
    const shared = { ...air, ...after, uEye: { value: new Vector3() }, uPx: { value: 1 } }
    const make = (vertexShader: string, own: object = {}) => new ShaderMaterial({
      glslVersion: GLSL3, vertexShader, fragmentShader: lightFragment, transparent: true, depthWrite: false, blending: AdditiveBlending, premultipliedAlpha: true, uniforms: { ...shared, ...own },
    })
    const loose = new BufferGeometry()
    loose.setAttribute('position', at(sparks.pos)); loose.setAttribute('aLook', at(sparks.look))
    // Hundreds of Lamps, too far off to be more than a line of lights each.
    const r = rng(83), spots: number[] = [], seeds: number[] = []
    for (let i = 0; i < lamps; i++) {
      const a = r() * 6.28, d = 6500 * Math.sqrt(r()), y = -6900 + 1500 * (r() - 0.5) - 700 * r(), way = a + 1.57 + (r() - 0.5) * 0.7, long = 260 + 180 * r()
      for (let k = 0; k < dots; k++) { const s = (k / (dots - 1) - 0.5) * long; spots.push(Math.cos(a) * d + Math.cos(way) * s, y, Math.sin(a) * d + Math.sin(way) * s); seeds.push(d / 6500, k / dots, r()) }
    }
    const city = new BufferGeometry()
    city.setAttribute('position', new BufferAttribute(new Float32Array(spots), 3)); city.setAttribute('aLook', new BufferAttribute(new Float32Array(seeds), 3))
    const nose = new BufferGeometry(), look = at(new Float32Array(3))
    nose.setAttribute('position', at(new Float32Array(3))); nose.setAttribute('aLook', look)
    return { loose, looseMat: make(sparkVertex), city, cityMat: make(cityVertex, { uPower: { value: 0 }, uMiddle: { value: new Vector3() } }), nose, noseMat: make(sparkVertex), look }
  }, [])
  useFrame(({ camera, gl }) => {
    loose.getAttribute('position').needsUpdate = true; loose.getAttribute('aLook').needsUpdate = true
    looseMat.uniforms.uEye.value.copy(camera.position)
    looseMat.uniforms.uPx.value = gl.getPixelRatio() * gl.domElement.clientHeight / 900
    cityMat.uniforms.uPower.value = sim.city.power
    cityMat.uniforms.uMiddle.value.set(sim.city.x, 0, sim.city.z)
    cityMat.visible = sim.city.power > 0.01
    const p = nose.getAttribute('position') as BufferAttribute, v = tmp.set(0, -0.2, -5.4).applyQuaternion(sim.craft.quat).add(sim.craft.pos)
    p.setXYZ(0, v.x, v.y, v.z); p.needsUpdate = true
    look.setXYZ(0, 3, 9, sim.beam.power * 2); look.needsUpdate = true
    noseMat.visible = sim.beam.power > 0.02
  })
  return (
    <>
      <points geometry={loose} material={looseMat} frustumCulled={false} layers={nearLayer} renderOrder={3} />
      <points geometry={city} material={cityMat} frustumCulled={false} layers={nearLayer} renderOrder={3} />
      <points geometry={nose} material={noseMat} frustumCulled={false} layers={nearLayer} renderOrder={4} />
    </>
  )
}
const tmp = new Vector3()
