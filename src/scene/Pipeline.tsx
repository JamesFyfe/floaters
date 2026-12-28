import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo } from 'react'
import {
  DepthTexture, FloatType, GLSL3, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, Matrix4, Mesh, NearestFilter, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, RGBAFormat, RepeatWrapping, Scene, ShaderMaterial, Vector2, Vector3, Vector4, WebGLRenderTarget, type WebGLRenderer,
} from 'three'
import { qualityPresets, spotTuning } from '../config/tuning.ts'
import { weatherSpan } from '../game/sky.ts'
import { sim } from '../game/sim.ts'
import { useGame } from '../state/store.ts'
import { after, air, linear, noiseTexture, ray, weatherTexture } from './air.ts'
import { bloomFragment, compositeFragment } from './shaders/composite.ts'
import { cloudFragment, temporalFragment } from './shaders/clouds.ts'
import { swirlFragment } from './shaders/swirl.ts'
import { fullscreenVertex } from './shaders/common.ts'

/** Things on this layer are drawn after the clouds: the aircraft and what is right beside it. */
export const nearLayer = 1

/** Points spread evenly over 0 to 1, whatever the count. */
const halton = (i: number, base: number) => {
  let f = 1, r = 0
  while (i > 0) { f /= base; r += f * (i % base); i = Math.floor(i / base) }
  return r
}
const pass = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ glslVersion: GLSL3, vertexShader: fullscreenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false })

function build() {
  const half = { type: HalfFloatType, format: RGBAFormat, depthBuffer: false } as const
  const scene = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
  scene.depthTexture = new DepthTexture(4, 4, FloatType)
  const march = new WebGLRenderTarget(4, 4, { ...half, count: 2 })
  march.textures[1].minFilter = march.textures[1].magFilter = NearestFilter
  const history = [0, 1].map(() => new WebGLRenderTarget(4, 4, { ...half, minFilter: LinearFilter, magFilter: LinearFilter }))
  const bloom = [0, 1].map(() => new WebGLRenderTarget(4, 4, half))
  const swirl = new WebGLRenderTarget(2048, 2048, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, wrapS: RepeatWrapping, wrapT: RepeatWrapping })
  const drawSwirl = pass(swirlFragment, { uNoise: { value: noiseTexture() } })
  const shift = { value: new Vector2() }
  const cloud = pass(cloudFragment, {
    ...air, ...ray, uNoise: { value: noiseTexture() }, uWeather: { value: weatherTexture() }, uSwirl: { value: swirl.texture },
    uSceneDepth: { value: scene.depthTexture }, uJitter: { value: 0 }, uSteps: { value: 64 }, uGrow: { value: 0.03 }, uShift: shift, uDome: { value: new Vector4() }, uCity: { value: new Vector3() },
  })
  const temporal = pass(temporalFragment, {
    ...ray, uNow: { value: march.textures[0] }, uNowDepth: { value: march.textures[1] }, uHistory: { value: null }, uSceneDepth: { value: scene.depthTexture }, uShift: shift,
    uPrevViewProj: { value: new Matrix4() }, uTexel: { value: new Vector2() }, uKeep: { value: 0.9 },
  })
  const composite = pass(compositeFragment, {
    ...air, ...ray, uScene: { value: scene.texture }, uSceneDepth: { value: scene.depthTexture }, uClouds: { value: null },
    uCloudDepth: { value: march.textures[1] }, uBloom: { value: bloom[0].texture }, uCloudTexel: { value: new Vector2() },
    uMoonDir: { value: new Vector3() }, uNoise: { value: noiseTexture() }, uSunAt: { value: new Vector3() }, uFade: { value: 1 }, uHot: { value: 0 }, uSpeed: { value: 0 },
    uMoons: { value: [new Vector4(), new Vector4(), new Vector4(), new Vector4()] },
    uMoonTint: { value: [linear('#e8cf7a'), linear('#d9d2c4'), linear('#a99a88'), linear('#7d7064')] },
  })
  const blur = pass(bloomFragment, { uFrom: { value: null }, uDir: { value: new Vector2() }, uCut: { value: 0 }, uVeil: { value: null } })
  const quad = new Mesh(new PlaneGeometry(2, 2), cloud)
  quad.frustumCulled = false
  const stage = new Scene()
  stage.add(quad)
  const eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const draw = (gl: WebGLRenderer, material: ShaderMaterial, target: WebGLRenderTarget | null) => {
    quad.material = material
    gl.setRenderTarget(target)
    gl.render(stage, eye)
  }
  return { swirl, drawSwirl: drawSwirl as ShaderMaterial | null, scene, march, history, bloom, cloud, temporal, composite, blur, draw, flip: 0, frame: 0, w: 0, h: 0, cw: 0, ch: 0, hw: 0, hh: 0, prevView: new Matrix4(), prevPos: new Vector3(), msaa: -1 }
}

// Four moons on slow arcs: direction seed, size as drawn (larger than life), speed.
const moons = [
  { a: 0.6, tilt: 0.42, r: 0.03, s: 2.2 },
  { a: 2.4, tilt: 0.3, r: 0.017, s: 1.4 },
  { a: 4.1, tilt: 0.55, r: 0.021, s: 0.9 },
  { a: 5.4, tilt: 0.36, r: 0.013, s: 0.5 },
]
const m4 = new Matrix4(), v3 = new Vector3(), look = new Vector3()

export function Pipeline() {
  const p = useMemo(build, [])
  const quality = useGame((s) => s.quality)
  const { gl } = useThree()
  useEffect(() => { gl.autoClear = false }, [gl])
  useEffect(() => () => { p.scene.dispose(); p.swirl.dispose(); p.march.dispose(); p.history.forEach((t) => t.dispose()); p.bloom.forEach((t) => t.dispose()) }, [p])

  useFrame(({ gl, scene, camera, size }) => {
    const cam = camera as PerspectiveCamera
    const q = qualityPresets[quality]
    const dpr = gl.getPixelRatio() * sim.renderScale
    const w = Math.max(8, Math.round(size.width * dpr)), h = Math.max(8, Math.round(size.height * dpr))
    const fresh = w !== p.w || h !== p.h || p.msaa !== q.msaa
    if (fresh) {
      p.w = w; p.h = h
      p.cw = Math.max(4, Math.round(w * q.cloudScale)); p.ch = Math.max(4, Math.round(h * q.cloudScale))
      if (p.msaa !== q.msaa) { p.scene.dispose(); p.scene.samples = q.msaa; p.msaa = q.msaa }
      p.scene.setSize(w, h)
      p.march.setSize(p.cw, p.ch)
      p.bloom.forEach((t) => t.setSize(Math.ceil(w / 5), Math.ceil(h / 5)))
    }
    // The gathered clouds keep one size while sharpness adapts, so a change never throws them away.
    const hw = Math.max(4, Math.round(size.width * gl.getPixelRatio() * q.cloudSharp)), hh = Math.max(4, Math.round(size.height * gl.getPixelRatio() * q.cloudSharp))
    const restart = hw !== p.hw || hh !== p.hh
    if (restart) { p.hw = hw; p.hh = hh; p.history.forEach((t) => t.setSize(hw, hh)) }
    p.frame++
    // The deck's map is drawn once.
    if (p.drawSwirl) { p.draw(gl, p.drawSwirl, p.swirl); p.drawSwirl = null }
    cam.updateMatrixWorld()
    const pos = cam.position
    ray.uCamBasis.value.extractRotation(cam.matrixWorld)
    const wrap = (n: number) => ((n % weatherSpan) + weatherSpan) % weatherSpan
    ray.uCam.value.set(wrap(pos.x), pos.y, wrap(pos.z))
    ray.uSpot.value.set(spotTuning.x - pos.x + ray.uCam.value.x, spotTuning.z - pos.z + ray.uCam.value.z)
    ray.uCloudTop.value = Math.hypot(spotTuning.x - pos.x, spotTuning.z - pos.z) < 52000 ? spotTuning.top + 100 : 3000
    const tan = Math.tan((cam.fov * Math.PI) / 360)
    ray.uTan.value.set(tan * cam.aspect, tan)
    ray.uNear.value = cam.near
    ray.uFar.value = cam.far
    // Lightning is placed in the world; the shader works in the wrapped map.
    const fl = air.uFlash.value
    fl.set(sim.flash.x - pos.x + ray.uCam.value.x, sim.flash.y, sim.flash.z - pos.z + ray.uCam.value.z, sim.flash.power)

    // Your own light catches the cloud round the nose.
    if (fl.w < 0.05 && sim.beam.power > 0.02) {
      look.set(0, 0, -170).applyQuaternion(sim.craft.quat).add(sim.craft.pos).sub(pos)
      fl.set(look.x + ray.uCam.value.x, pos.y + look.y, look.z + ray.uCam.value.z, sim.beam.power * 0.16)
    }
    const { dome, domeAt } = sim.below, { city } = sim
    p.cloud.uniforms.uCity.value.set(city.x - pos.x + ray.uCam.value.x, city.z - pos.z + ray.uCam.value.z, city.power)
    p.cloud.uniforms.uDome.value.set(domeAt.x - pos.x + ray.uCam.value.x, domeAt.z - pos.z + ray.uCam.value.z, dome * 4300, 4200)
    ray.uCloudTop.value += dome * 4300

    // Creatures
    gl.setRenderTarget(p.scene)
    gl.setClearColor(0x000000, 0)
    gl.clear()
    cam.layers.set(0)
    gl.render(scene, cam)

    // Clouds
    p.cloud.uniforms.uJitter.value = (p.frame * 0.61803398875) % 1
    p.cloud.uniforms.uSteps.value = q.steps
    p.cloud.uniforms.uGrow.value = q.grow
    p.cloud.uniforms.uShift.value.set((halton(p.frame % 32 + 1, 2) - 0.5) / p.cw, (halton(p.frame % 32 + 1, 3) - 0.5) / p.ch)
    p.draw(gl, p.cloud, p.march)
    const now = p.history[p.flip], old = p.history[1 - p.flip]
    p.flip = 1 - p.flip
    const t = p.temporal.uniforms
    t.uHistory.value = old.texture
    t.uTexel.value.set(1 / p.cw, 1 / p.ch)
    v3.copy(pos).sub(p.prevPos)
    t.uKeep.value = restart || v3.length() > 400 ? 0 : 0.93
    t.uPrevViewProj.value.copy(p.prevView).multiply(m4.makeTranslation(v3.x, v3.y, v3.z))
    p.draw(gl, p.temporal, now)
    m4.extractRotation(cam.matrixWorld).invert()
    p.prevView.copy(cam.projectionMatrix).multiply(m4)
    p.prevPos.copy(pos)

    // Glow
    const b = p.blur.uniforms
    b.uFrom.value = p.scene.texture; b.uCut.value = 0.9; b.uVeil.value = now.texture; b.uDir.value.set(1.6 / p.bloom[0].width, 0)
    p.draw(gl, p.blur, p.bloom[1])
    b.uFrom.value = p.bloom[1].texture; b.uCut.value = 0; b.uDir.value.set(0, 1.6 / p.bloom[0].height)
    p.draw(gl, p.blur, p.bloom[0])

    const c = p.composite.uniforms
    c.uClouds.value = now.texture
    c.uCloudTexel.value.set(1 / p.hw, 1 / p.hh)
    // Where the sun is on the screen; nothing when it is behind or well out of view.
    v3.copy(air.uSunDir.value).multiplyScalar(1000).add(pos)
    const front = v3.clone().sub(pos).dot(look.set(0, 0, -1).applyQuaternion(cam.quaternion)) > 0
    v3.project(cam)
    const off = Math.max(Math.abs(v3.x), Math.abs(v3.y))
    c.uSunAt.value.set(v3.x * 0.5 + 0.5, v3.y * 0.5 + 0.5, front ? Math.max(0, 1 - Math.max(0, off - 1) / 0.8) * Math.exp(Math.min(0, pos.y + 500) / 1500) : 0)
    c.uFade.value = sim.fade
    c.uHot.value = Math.max(0, sim.craft.heat - 0.7) * 3
    c.uSpeed.value = Math.max(0, Math.min(1, (sim.speed - 220) / 200))
    moons.forEach((m, i) => {
      const a = m.a + sim.tod * m.s
      c.uMoons.value[i].set(Math.cos(a), m.tilt + 0.25 * Math.sin(a * 0.7), Math.sin(a), 0)
      const l = Math.hypot(c.uMoons.value[i].x, c.uMoons.value[i].y, c.uMoons.value[i].z)
      c.uMoons.value[i].divideScalar(l)
      c.uMoons.value[i].w = m.r
    })
    p.draw(gl, p.composite, null)

    // What the clouds may hide, and the aircraft over the top.
    after.uClouds.value = now.texture; after.uCloudDepth.value = p.march.textures[1]; after.uSceneDepth.value = p.scene.depthTexture
    gl.getDrawingBufferSize(after.uFrame.value)
    after.uNearFar.value.set(cam.near, cam.far); after.uFade.value = sim.fade
    gl.clearDepth()
    cam.layers.set(nearLayer)
    gl.render(scene, cam)
    cam.layers.set(0)
    sim.afterRender?.(gl.domElement)
    sim.afterRender = undefined
  }, 1)
  return null
}
