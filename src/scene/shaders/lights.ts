import { afterGLSL } from './common.ts'

/** Points placed relative to the eye, hidden behind clouds and creatures by looking at the frame so far. */
const place = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 aLook;
out vec3 vTint;
uniform vec3 uEye; uniform float uPx;
${afterGLSL}
/** through is how much still comes through whatever is in the way. */
float put(vec3 world, float size, float least, float through) {
  vec4 v = viewMatrix * vec4(world, 1.);
  gl_Position = projectionMatrix * v;
  float d = -v.z;
  if (d < 1.) { gl_Position = vec4(2., 2., 2., 1.); return 0.; }
  float px = size * 900. / d;
  gl_PointSize = clamp(px, least, 26.) * uPx * 2.2;
  vec2 uv = gl_Position.xy / gl_Position.w * .5 + .5;
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1.) return 0.;
  // Smaller than a dot can be drawn, it only gets fainter.
  return smoothstep(6., 45., d) * mix(through, 1., seen(uv, length(v.xyz), d)) * min(1., .35 + .65 * px / least);
}
`
export const sparkVertex = place + /* glsl */ `
void main() {
  float show = aLook.z > 0. ? put(position, aLook.y, 1.6, 0.) : 0.;
  if (show <= .003) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = aLook.x;
  vec3 c = k < .5 ? vec3(1., .74, .32) : k < 1.5 ? vec3(.30, 1., .80) : k < 2.5 ? vec3(1., .42, .22) : vec3(.62, .78, 1.);
  vTint = c * aLook.z * show * uFade;
}
`
export const cityVertex = place + /* glsl */ `
uniform float uPower; uniform vec3 uMiddle; uniform float uTime;
void main() {
  // The light spreads out from the middle, and runs head to tail along each.
  float on = smoothstep(aLook.x * .7, aLook.x * .7 + .3, uPower) * (.55 + .45 * sin(uTime * 3. - aLook.y * 6.283 + aLook.z * 6.));
  vec3 p = position + uMiddle;
  float show = on > .01 ? put(p, 26., 2.6, .28) : 0.;
  // Thick air, but these are bright.
  show *= exp(-distance(p, uEye) / 7500.);
  if (show <= .003) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vTint = vec3(.34, .66, 1.) * on * show * 1.9 * uFade;
}
`
export const lightFragment = /* glsl */ `
precision highp float;
in vec3 vTint;
out vec4 outColor;
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float core = smoothstep(.34, .10, r), halo = pow(max(0., 1. - r), 2.4);
  outColor = vec4(vTint * (halo * .7 + core * .8) + vec3(core) * dot(vTint, vec3(.25)), 0.);
}
`
