import { airGLSL } from './common.ts'
import { padZ } from '../../game/giantShape.ts'

/**
 * Skimmers: small flyers that live in the air round a Giant. Every one finds its own place from the clock
 * alone, in her frame, so thousands cost the game nothing.
 */
export const skimmerVertex = /* glsl */ `
in vec4 aKind; in vec4 aBird;    // group, place in it (two numbers), size
out vec3 vWorld; out vec3 vN; out float vTip; out float vTone; out vec4 vKind; out vec3 vL;
uniform float uClock; uniform float uScale; uniform float uBody;
uniform float uBurst; uniform float uSettle; uniform vec4 uJoin; uniform vec4 uGather;
float girth(float u) { return pow(max(sin(3.14159 * pow(u, .62)), 0.), .72) * (1. - .28 * u); }

vec3 path(float t) {
  float g = aBird.x, turn = mod(g, 2.) * 2. - 1.;
  float a = t * (.075 + .012 * mod(g, 3.)) * turn + g * 2.4;
  vec3 c = vec3(cos(a) * (640. + 130. * mod(g, 4.)), 330. + 210. * sin(a * 1.7 + g) + 60. * mod(g, 3.), sin(a) * (1050. + 150. * mod(g, 5.)) - 150.);
  // Each keeps a loose place in the flock, and the whole flock stretches and folds.
  float b = aBird.y * 6.283, r = 40. + 130. * aBird.z;
  float loose = 1. + .5 * sin(t * .21 + g);
  c += vec3(cos(b + t * .17) * r * loose, sin(b * 3. + t * .33) * r * .42, sin(b + t * .17) * r * 1.5);
  c += vec3(sin(t * .9 + b * 5.), sin(t * 1.1 + b * 7.), 0.) * 7.;
  // At sunset all the flocks pour together into one shape that folds and stretches.
  if (uGather.w > .001) {
    float q = fract(aBird.y * 7.3 + g * .13) * 6.283, h = aBird.z - .5;
    vec3 shape = vec3(sin(q + t * .16) * (420. + 230. * sin(t * .19 + q)), h * 330. + sin(q * 2. + t * .37) * 150., cos(q + t * .16) * (300. + 170. * cos(t * .23 + q * 2.)));
    c = mix(c, uGather.xyz + shape, smoothstep(aBird.y * .3, aBird.y * .3 + .7, uGather.w));
  }
  // Two flocks take you in.
  if (g < 1.5) c = mix(c, uJoin.xyz + vec3(cos(b + t * .3) * (50. + 130. * aBird.z), sin(b * 3. + t * .5) * 44., sin(b + t * .3) * (60. + 150. * aBird.z)) / uScale, uJoin.w);
  // Alarm: up and out, all at once.
  c += normalize(c * vec3(1., .5, 1.) + vec3(0., 1., 0.)) * uBurst * (260. + 420. * aBird.z) + vec3(0., 260., 0.) * uBurst;
  // Night: down onto her back, each to its own place, clear of the landing ring.
  float k = smoothstep(aBird.y * .55, aBird.y * .55 + .45, uSettle);
  if (k > 0.) {
    float u = .2 + .6 * fract(aBird.z * 5.1 + g * .37), w = (fract(aBird.y * 9.7 + g * .21) - .5) * 1.25, z = -1500. + u * 3000.;
    if (abs(z - ${padZ.toFixed(1)}) < 90. && abs(w) < .35) w += .5;
    float swim = sin(uBody * .42 - z * .0021) * 40. * (.25 + 2.4 * u * u);
    c = mix(c, vec3(440. * girth(u) * w, 300. * girth(u) * sqrt(1. - w * w) + swim + 3. / uScale, z), k);
  }
  // Nobody flies into anybody: they part round the aircraft.
  vec3 off = c - uJoin.xyz;
  float room = length(off);
  c += off / max(room, .01) * max(0., 34. / uScale - room);
  return c;
}

void main() {
  vec3 here = path(uClock), next = path(uClock + .35);
  vec3 f = normalize(next - here + vec3(0., 0., -.02));
  vec3 bend = normalize(path(uClock + .7) - next) - f;
  vec3 up = normalize(vec3(0., 1., 0.) + bend * 7.), side = normalize(cross(f, up));
  up = cross(side, f);
  float flapOn = max(uBurst, smoothstep(-.35, .5, sin(uClock * .8 + aBird.y * 31.))) * (1. - uSettle);
  float ph = uClock * (7.5 - aBird.w * .12) + aBird.y * 40.;
  ph -= .3 * sin(ph);
  float s = abs(position.x), way = position.x < 0. ? -1. : 1., power = .85 * flapOn;
  vec3 q = position, n = normal;
  if (aKind.x > .5 && aKind.x < 1.5) {
    // The arm beats and the long hand bends after it. Gliding, the wings are held in a shallow bow.
    float arm = min(s, .38), hand = max(s - .38, 0.), rise = max(0., cos(ph)) * power;
    float a = .16 + power * .72 * sin(ph) - uSettle * .08, b = a - .22 * (1. - flapOn) + power * .75 * sin(ph - 1.1);
    float at = mix(a, b, smoothstep(0., .08, hand));
    vec2 e = vec2(cos(a), sin(a)) * arm + vec2(cos(b), sin(b)) * hand * (1. - .25 * rise);
    q = vec3(way * e.x, e.y + q.y, q.z + hand * rise * .5);
    q.y -= cos(ph) * power * aKind.z * s * .16;
    n = vec3(way * (n.x * way * cos(at) - n.y * sin(at)), n.x * way * sin(at) + n.y * cos(at), n.z);
  } else if (aKind.x > 1.5) {
    q.y += sin(uClock * 5. - aKind.y * 4. + aBird.y * 20.) * .10 * aKind.y;
    q.x += (sin(uClock * 3.1 - aKind.y * 3. + aBird.y * 9.) * .06 + dot(bend, side) * .8) * aKind.y;
  }
  q.y -= sin(ph) * power * .07;
  vec3 p = (side * q.x + up * q.y - f * q.z) * aBird.w / uScale;
  vec4 w = modelMatrix * vec4(here + p, 1.);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * normalize(side * n.x + up * n.y - f * n.z);
  vTip = aKind.x < .5 ? 0. : s; vTone = aBird.y; vKind = aKind; vL = position;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const skimmerFragment = /* glsl */ `
precision highp float;
in vec3 vWorld; in vec3 vN; in float vTip; in float vTone; in vec4 vKind; in vec3 vL;
out vec4 outColor;
uniform vec3 uGlowTint;
${airGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  bool body = vKind.x < .5, wing = vKind.x > .5 && vKind.x < 1.5;
  if (!body && dot(N, V) < 0.) N = -N;
  float px = fwidth(vL.x) + fwidth(vL.z), near = smoothstep(.05, .012, px);
  // Coral wings going plum at the tip, a dark front edge, pale bars, and each flock a little different.
  vec3 coral = mix(vec3(.92, .42, .24), vec3(.90, .56, .26), vTone), plum = vec3(.34, .11, .28);
  vec3 col = mix(coral, plum, smoothstep(.40, .95, vTip));
  if (wing) {
    col = mix(col, plum * .7, smoothstep(.22, .06, vKind.z) * .75);
    float bar = smoothstep(.35, .75, sin(vTip * 24. + vKind.z * 3.));
    col = mix(col, vec3(1., .84, .66), bar * smoothstep(.35, .7, vKind.z) * .55 * near);
    col *= 1. - .25 * near * pow(abs(sin(vL.x * 60. + vL.z * 16.)), 8.);
    col = mix(col, vec3(.97, .86, .72), smoothstep(.22, .04, vTip) * .5);
  } else if (body) {
    col = mix(vec3(.40, .16, .22), vec3(.97, .86, .74), smoothstep(.035, -.02, vL.y));
    col = mix(col, vec3(.02), smoothstep(.030, .018, length(vec2(vL.z + .36, vL.y - .035))) * near);
  } else col = mix(coral, plum, vKind.y);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float back = clamp(-dot(N, uKey), 0., 1.) + pow(clamp(dot(-V, uKey), 0., 1.), 4.);
  vec3 c = col * (uKeyColor * (clamp(dot(N, uKey) * .8 + .2, 0., 1.) * .24 + back * (body ? .02 : .2)) * sunD + uAmbient * .7 * skyD + murk(vWorld.y));
  c += uGlowTint * (wing ? smoothstep(.8, 1., vTip) : vKind.x > 1.5 ? smoothstep(.75, .95, vKind.y) : 0.) * clamp(1.1 - uDay, .1, 1.) * 1.6;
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
