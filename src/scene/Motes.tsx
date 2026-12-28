import { useFrame } from '@react-three/fiber'
import { useMemo } from 'react'
import { BufferAttribute, BufferGeometry, GLSL3, ShaderMaterial, Vector3, Vector4 } from 'three'
import { qualityPresets, thermalTuning } from '../config/tuning.ts'
import { foodIn } from '../game/life/world.ts'
import { rng } from '../game/noise.ts'
import { sim } from '../game/sim.ts'
import { thermalsNear } from '../game/sky.ts'
import { useGame } from '../state/store.ts'
import { air } from './air.ts'
import { nearLayer } from './Pipeline.tsx'

const around = 520

/** Loose motes round the camera. Each is a short line along its motion past you, so speed can be read. */
const looseVertex = /* glsl */ `
in vec4 aSeed; in float aEnd;
out float vA; out float vEnd;
uniform float uTime; uniform vec3 uBoxCam; uniform vec3 uRush; uniform float uBright;
void main() {
  vec3 drift = vec3(sin(uTime * .2 + aSeed.w * 6.) * 6., -uTime * (2. + 3. * aSeed.w), cos(uTime * .17 + aSeed.w * 9.) * 6.);
  vec3 p = mod(aSeed.xyz * ${(around * 2).toFixed(1)} + drift - uBoxCam, ${(around * 2).toFixed(1)}) - ${around.toFixed(1)};
  float d = length(p);
  p += uRush * aEnd * (.5 + aSeed.w);
  vA = smoothstep(${around.toFixed(1)}, ${(around * 0.55).toFixed(1)}, d) * smoothstep(5., 20., d) * uBright * (.35 + .65 * aSeed.w);
  vEnd = aEnd;
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.);
}
`
const looseFragment = /* glsl */ `
precision highp float;
in float vA; in float vEnd; out vec4 outColor;
uniform float uDay;
void main() { outColor = vec4(mix(vec3(.55, .95, .80), vec3(1., .93, .78), uDay), vA * (1. - vEnd * .7)); }
`
/** Columns of motes riding rising air. */
const columnVertex = /* glsl */ `
in vec4 aSeed;
out float vA; out float vHue;
uniform float uTime; uniform vec4 uCols[4]; uniform vec3 uEye; uniform float uPx;
void main() {
  int k = int(aSeed.w * 3.999);
  vec4 c = uCols[k];
  float speed = 45. + 40. * fract(aSeed.w * 91.7);
  float span = ${(thermalTuning.top - thermalTuning.floor).toFixed(1)};
  float y = mod(aSeed.y * span + uTime * speed, span);
  float r = ${thermalTuning.radius.toFixed(1)} * .95 * sqrt(aSeed.x) * (.55 + .45 * sin(y * .0012 + float(k)));
  float a = aSeed.z * 6.283 + y * .004 + uTime * .12;
  vec3 w = vec3(c.x + cos(a) * r, ${thermalTuning.floor.toFixed(1)} + y, c.y + sin(a) * r);
  vec3 p = w - uEye;
  float d = length(p);
  vA = smoothstep(7000., 2500., d) * smoothstep(6., 40., d) * smoothstep(0., 700., y) * smoothstep(span, span - 700., y) * c.z;
  // Rarely, a whole column flashes in step.
  vA *= 1. + 1.6 * pow(max(0., sin(uTime * 2.4)), 24.) * smoothstep(.93, .97, sin(uTime * .021 + c.x));
  vHue = fract(aSeed.w * 37.);
  gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * p, 1.);
  gl_PointSize = clamp((6. + 9. * fract(aSeed.w * 13.)) * 700. / d, 2.6, 34.) * uPx;
}
`
const columnFragment = /* glsl */ `
precision highp float;
in float vA; in float vHue; out vec4 outColor;
uniform float uDay;
void main() {
  float d = length(gl_PointCoord - .5) * 2.;
  float core = smoothstep(.55, .1, d), halo = smoothstep(1., 0., d);
  vec3 c = mix(mix(vec3(.05, .72, .62), vec3(.34, .92, .46), vHue), mix(vec3(.95, .60, .18), vec3(1., .82, .42), vHue), uDay);
  c = mix(c, vec3(1.), core * .65);
  outColor = vec4(c, vA * (core * .9 + halo * mix(.5, .38, uDay)));
}
`

export function Motes() {
  const count = useGame((s) => qualityPresets[s.quality].motes)
  const { loose, looseMat, cols, colMat } = useMemo(() => {
    const r = rng(9)
    const seeds = new Float32Array(count * 8), ends = new Float32Array(count * 2)
    for (let i = 0; i < count; i++) {
      const s = [r(), r(), r(), r()]
      seeds.set(s, i * 8); seeds.set(s, i * 8 + 4)
      ends[i * 2 + 1] = 1
    }
    const loose = new BufferGeometry()
    loose.setAttribute('position', new BufferAttribute(new Float32Array(count * 6), 3))
    loose.setAttribute('aSeed', new BufferAttribute(seeds, 4))
    loose.setAttribute('aEnd', new BufferAttribute(ends, 1))
    const looseMat = new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: looseVertex, fragmentShader: looseFragment, transparent: true, depthWrite: false,
      uniforms: { uTime: air.uTime, uDay: air.uDay, uBoxCam: { value: new Vector3() }, uRush: { value: new Vector3() }, uBright: { value: 1 } },
    })
    const n = count * 3
    const cs = Float32Array.from({ length: n * 4 }, r)
    const cols = new BufferGeometry()
    cols.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3))
    cols.setAttribute('aSeed', new BufferAttribute(cs, 4))
    const colMat = new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: columnVertex, fragmentShader: columnFragment, transparent: true, depthWrite: false,
      uniforms: { uTime: air.uTime, uDay: air.uDay, uCols: { value: Array.from({ length: 4 }, () => new Vector4()) }, uEye: { value: new Vector3() }, uPx: { value: 1 } },
    })
    return { loose, looseMat, cols, colMat }
  }, [count])
  useFrame(({ camera, gl }, dt) => {
    const u = looseMat.uniforms, c = camera.position, w = around * 2
    u.uBoxCam.value.set(((c.x % w) + w) % w, ((c.y % w) + w) % w, ((c.z % w) + w) % w)
    u.uRush.value.copy(sim.craft.vel).multiplyScalar(-Math.min(0.03, Math.max(0.008, dt)) * 1.3)
    u.uBright.value = sim.dock ? 0.4 : 0.85
    colMat.uniforms.uEye.value.copy(c)
    colMat.uniforms.uPx.value = gl.getPixelRatio()
    thermalsNear(c.x, c.z, 4).forEach((t, i) => colMat.uniforms.uCols.value[i].set(t.x, t.z, t.strength * (0.12 + 0.88 * foodIn(t, sim.time)) * (0.75 + 0.6 * sim.day.dawn), 0))
  })
  return (
    <>
      <lineSegments geometry={loose} material={looseMat} frustumCulled={false} layers={nearLayer} />
      <points geometry={cols} material={colMat} frustumCulled={false} layers={nearLayer} />
    </>
  )
}
