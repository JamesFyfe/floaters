import { Color, Data3DTexture, DataTexture, LinearFilter, LinearMipmapLinearFilter, Matrix4, RGFormat, RGBAFormat, RepeatWrapping, type Texture, Vector2, Vector3, Vector4 } from 'three'
import { journeyTuning } from '../config/tuning.ts'
import { sim } from '../game/sim.ts'
import { useGame } from '../state/store.ts'
import { cloudNoiseSize } from '../game/noise.ts'
import { lightAt, noisePixels, weatherPixels, weatherSize } from '../game/sky.ts'

// The rate can stay set until launch, even after the lantern empties or she fills.
export function givingLight() {
  const { dock, light } = sim
  return light.rate > 0 && light.carried > 0 && dock?.t === 1 && useGame.getState().journey.giants[dock.giant.name]?.light < journeyTuning.maxLight
}

/** Uniforms shared by reference: set once a frame, seen by every material. */
export const air = {
  uKey: { value: new Vector3(0, 1, 0) },
  uKeyColor: { value: new Vector3() },
  uSunDir: { value: new Vector3() },
  uZenith: { value: new Vector3() },
  uHorizon: { value: new Vector3() },
  uAmbient: { value: new Vector3() },
  uDay: { value: 1 },
  uTime: { value: 0 },
  uFlash: { value: new Vector4(0, 0, 0, 0) },
}
export const ray = {
  uCamBasis: { value: new Matrix4() },
  uCam: { value: new Vector3() },
  uTan: { value: new Vector2(1, 1) },
  uNear: { value: 1 },
  uFar: { value: 1 },
  /** The Red Spot's middle, in the wrapped map near the camera, and how high clouds can stand. */
  uSpot: { value: new Vector2() },
  uCloudTop: { value: 3000 },
}
/** For things drawn after the clouds that still have to pass behind them: what the frame holds so far. */
export const after = {
  uClouds: { value: null as Texture | null },
  uCloudDepth: { value: null as Texture | null },
  uSceneDepth: { value: null as Texture | null },
  uFrame: { value: new Vector2(1, 1) },
  uNearFar: { value: new Vector2(1, 1) },
  uFade: { value: 1 },
}
/** The plane's place and its shadow, for creatures to catch. */
export const craftUniform = { value: new Vector3() }

export function setLight(tod: number, time: number) {
  const l = lightAt(tod)
  air.uKey.value.set(...l.key)
  air.uKeyColor.value.set(...l.keyColor)
  air.uSunDir.value.set(...l.sun)
  air.uZenith.value.set(...l.zenith)
  air.uHorizon.value.set(...l.horizon)
  air.uAmbient.value.set(...l.ambient)
  air.uDay.value = l.day
  air.uTime.value = time
  return l
}

let noiseTex: Data3DTexture | undefined
export function noiseTexture() {
  if (noiseTex) return noiseTex
  const s = cloudNoiseSize
  noiseTex = new Data3DTexture(noisePixels() as Uint8Array<ArrayBuffer>, s, s, s)
  noiseTex.format = RGFormat
  noiseTex.wrapS = noiseTex.wrapT = noiseTex.wrapR = RepeatWrapping
  noiseTex.magFilter = LinearFilter
  noiseTex.minFilter = LinearMipmapLinearFilter
  noiseTex.generateMipmaps = true
  noiseTex.unpackAlignment = 1
  noiseTex.needsUpdate = true
  return noiseTex
}
let weatherTex: DataTexture | undefined
export function weatherTexture() {
  if (weatherTex) return weatherTex
  weatherTex = new DataTexture(weatherPixels() as Uint8Array<ArrayBuffer>, weatherSize, weatherSize, RGBAFormat)
  weatherTex.wrapS = weatherTex.wrapT = RepeatWrapping
  weatherTex.magFilter = weatherTex.minFilter = LinearFilter
  weatherTex.needsUpdate = true
  return weatherTex
}
export const linear = (hex: string) => {
  const c = new Color(hex)
  return new Vector3(c.r, c.g, c.b)
}
