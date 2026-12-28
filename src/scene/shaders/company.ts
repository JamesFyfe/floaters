import { airGLSL } from './common.ts'

/**
 * Skimmers: small flyers that live in the air round a Giant. Every one finds its own place from the clock
 * alone, in her frame, so thousands cost the game nothing.
 */
export const skimmerVertex = /* glsl */ `
in vec4 aBird;    // group, place in it (two numbers), size
out vec3 vWorld; out vec3 vN; out float vTip; out float vTone;
uniform float uClock; uniform float uScale;

vec3 path(float t) {
  float g = aBird.x, turn = mod(g, 2.) * 2. - 1.;
  float a = t * (.075 + .012 * mod(g, 3.)) * turn + g * 2.4;
  vec3 c = vec3(cos(a) * (640. + 130. * mod(g, 4.)), 330. + 210. * sin(a * 1.7 + g) + 60. * mod(g, 3.), sin(a) * (1050. + 150. * mod(g, 5.)) - 150.);
  // Each keeps a loose place in the flock, and the whole flock stretches and folds.
  float b = aBird.y * 6.283, r = 40. + 130. * aBird.z;
  float loose = 1. + .5 * sin(t * .21 + g);
  c += vec3(cos(b + t * .17) * r * loose, sin(b * 3. + t * .33) * r * .42, sin(b + t * .17) * r * 1.5);
  return c + vec3(sin(t * .9 + b * 5.), sin(t * 1.1 + b * 7.), 0.) * 7.;
}

void main() {
  vec3 here = path(uClock), next = path(uClock + .35);
  vec3 f = normalize(next - here);
  vec3 bend = normalize(path(uClock + .7) - next) - f;
  vec3 up = normalize(vec3(0., 1., 0.) + bend * 7.), side = normalize(cross(f, up));
  up = cross(side, f);
  float flapOn = smoothstep(-.35, .5, sin(uClock * .8 + aBird.y * 31.));
  float beat = sin(uClock * (7.5 - aBird.w * .12) + aBird.y * 40.);
  float s = abs(position.x);
  float lift = s * s * (.16 + beat * .62 * flapOn);
  vec3 p = (side * position.x + up * (position.y + lift) - f * position.z) * aBird.w / uScale;
  vec4 w = modelMatrix * vec4(here + p, 1.);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * normalize(up - side * sign(position.x) * s * beat * .8 * flapOn);
  vTip = s; vTone = aBird.y;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const skimmerFragment = /* glsl */ `
precision highp float;
in vec3 vWorld; in vec3 vN; in float vTip; in float vTone;
out vec4 outColor;
uniform vec3 uGlowTint;
${airGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  bool below = dot(N, V) < 0.;
  if (below) N = -N;
  vec3 col = below ? vec3(.92, .80, .70) : mix(vec3(.90, .42, .26), vec3(.36, .13, .30), smoothstep(.35, .95, vTip));
  col = mix(col, vec3(.95, .86, .74), smoothstep(.2, 0., vTip) * .6);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float back = clamp(-dot(N, uKey), 0., 1.) + pow(clamp(dot(-V, uKey), 0., 1.), 4.);
  vec3 c = col * (uKeyColor * (clamp(dot(N, uKey) * .8 + .2, 0., 1.) * .24 + back * .2) * sunD + uAmbient * .7 * skyD + murk(vWorld.y));
  c += uGlowTint * smoothstep(.8, 1., vTip) * clamp(1.1 - uDay, .1, 1.) * 1.6;
  outColor = vec4(c, 1.);
}
`

/** Her breath: warm mist thrown up from the crown of her head, once every so often. */
export const breathVertex = /* glsl */ `
in vec3 aPuff;    // delay, and two chance numbers
out vec2 vAt; out float vShow; out vec3 vWorld;
uniform float uClock; uniform float uAwake;
uniform vec3 uVent;
void main() {
  float age = mod(uClock, 15.) - aPuff.x * 2.6;
  float a = clamp(age / 7.5, 0., 1.);
  float rise = 1. - exp(-a * 4.2);
  vec3 p = uVent + vec3((aPuff.y - .5) * (24. + 230. * rise), rise * (330. + 170. * aPuff.z), rise * 90. + a * 420. + (aPuff.z - .5) * 120. * rise);
  vec4 v = modelViewMatrix * vec4(p, 1.);
  float size = (14. + 150. * rise) * length(modelMatrix[0].xyz);
  v.xy += position.xy * size;
  vAt = position.xy;
  vWorld = (modelMatrix * vec4(p, 1.)).xyz;
  vShow = age > 0. ? smoothstep(0., .04, a) * pow(1. - a, 1.7) * uAwake : 0.;
  gl_Position = vShow > 0. ? projectionMatrix * v : vec4(2., 2., 2., 1.);
}
`
export const breathFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vAt; in float vShow; in vec3 vWorld;
out vec4 outColor;
uniform sampler3D uNoise;
${airGLSL}
void main() {
  float r = length(vAt);
  float n = texture(uNoise, vWorld / 260. + vec3(0., -uTime * .05, 0.)).g;
  float a = smoothstep(1., .1, r + (n - .5) * .7) * vShow * .34;
  if (a < .004) discard;
  vec3 V = normalize(cameraPosition - vWorld);
  vec3 c = vec3(1., .95, .90) * (uKeyColor * (.13 + .22 * pow(clamp(dot(-V, uKey), 0., 1.), 3.)) * sunDepth(vWorld.y) + uAmbient * .75 * skyDepth(vWorld.y));
  outColor = vec4(c * a, a);
}
`
