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
export const dropVertex = place + /* glsl */ `
in float aValue;
uniform float uTime;
void main() {
  float worth = aValue / 15.;
  float show = put(position, 24. + worth * 28., 9., .55) * (1. - smoothstep(2900., 4300., distance(position, uEye)));
  gl_PointSize *= .86 + worth * .62;
  if (show <= .003) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vTint = vec3(1., .55, .08) * (2.3 + worth * 2.5 + .5 * sin(uTime * 3. + position.x * .01)) * show * uFade;
}
`
// A single draw in the aircraft's frame. Each seed keeps its own speed and place along the wing.
export const lanternVertex = /* glsl */ `
uniform vec3 uLoad;
uniform float uFold, uTime, uPx, uFade;
out vec3 vTint;
void main() {
  float giving = step(.5, uLoad.z), pop = pow(uLoad.y, 3.);
  float age = fract(position.x + uTime * (1.3 + position.y));
  float side = 2. * step(.5, position.z) - 1.;
  float span = fract(position.z * 2.);
  float fold = smoothstep(0., 1., uFold) * 1.12;
  float x = .6 + span * 7. * cos(fold);
  vec3 p = vec3(side * x, -.32 + span * span, 1.5 + span * 7. * sin(fold));
  float power = max(giving, uLoad.x * uLoad.x) + pop;
  float size = .28 + .45 * position.y;
  if (gl_VertexID == 0) {
    p = vec3(0., -.8, 1.);
    size = 8. + 4. * pop;
    power *= .45;
  } else {
    if (giving > 0.) {
      p.x *= .36 + age * 1.6;
      p.y -= age * age * 5.;
      p.z += sin(span * 19.) * age * 4.;
    } else {
      p.z += age * (18. + position.y * 12.);
      p.xy += age * vec2(sin(position.x * 50.) * 3., position.y * 4. - 2.);
      power *= step(position.y, uLoad.x * .7 + pop) * step(-.5, uLoad.z);
    }
    power *= (1. - age) * (.5 + .7 * sin(3.14 * age));
  }
  vec4 view = modelViewMatrix * vec4(p, 1.);
  gl_Position = projectionMatrix * view;
  gl_PointSize = uPx * clamp(size * 900. / max(1., -view.z), 3., gl_VertexID == 0 ? 300. : 24.);
  vTint = vec3(1., .49, .075) * power * uFade * smoothstep(3., 12., -view.z);
}
`
export const cityVertex = place + /* glsl */ `
uniform float uPower; uniform vec3 uMiddle; uniform float uTime;
void main() {
  // The light spreads out from the middle, and runs head to tail along each.
  float on = smoothstep(aLook.x * .7, aLook.x * .7 + .3, uPower) * (.55 + .45 * sin(uTime * 3. - aLook.y * 6.283 + aLook.z * 6.));
  vec3 p = position + uMiddle;
  float show = on > .01 ? put(p, 34., 3.4, .45) : 0.;
  // Thick air, but these are bright.
  show *= exp(-distance(p, uEye) / 7500.);
  if (show <= .003) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vTint = vec3(.34, .66, 1.) * on * show * 3. * uFade;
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
