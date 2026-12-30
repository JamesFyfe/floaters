import { airGLSL } from './common.ts'

/**
 * How a flyer moves, for Tenders and Hunters alike. `ph` is where it is in its wingbeat and `power` how hard it beats.
 * `mood` x: turning, right above 0. y: jaw open. z: claws forward. w: wings drawn in to dive.
 */
const pose = /* glsl */ `
void pose(inout vec3 p, inout vec3 n, vec4 kind, float ph, float power, vec4 mood) {
  // Down fast, up slowly.
  float w = ph - .35 * sin(ph), up = sin(w), rise = cos(w), side = p.x < 0. ? -1. : 1.;
  if (kind.x > .5 && kind.x < 1.5) {
    // Two joints: the arm swings from the shoulder and the hand follows late from the wrist.
    float r = max(abs(p.x) - .05, 0.), arm = min(r, .323), hand = max(r - .323, 0.), z = p.z, lift = p.y;
    float fold = power * max(0., rise), tuck = mood.w;
    float a = .10 + power * .56 * up - .10 * tuck - side * mood.x * .10;
    float b = a + power * (.42 * sin(w - 1.) - .30 * fold) + hand * (.10 + power * .55 * sin(w - 1.8)) - .12 * tuck;
    float at = mix(a, b, smoothstep(0., .05, hand));
    vec2 q = vec2(cos(a), sin(a)) * arm * (1. - .30 * tuck) + vec2(cos(b), sin(b)) * hand * (1. - .22 * fold - .45 * tuck);
    p.x = side * (.05 + q.x - sin(at) * lift);
    p.y = q.y + cos(at) * lift;
    // On the way up the hand is swept back, out of the wind.
    p.z += hand * (.30 * fold + .85 * tuck) - arm * .15 * tuck;
    // The arm leads and the skin behind it follows, filling like a sail.
    p.y -= rise * power * (z + .15) * r * .34;
    p.y -= (1. - kind.z) * (rise * power * .030 - sin(uClock * 8. - z * 15. + r * 10.) * .005 * (1. + tuck)) * smoothstep(0., .2, r);
    vec2 m = vec2(n.x * side, n.y);
    n = vec3(side * (m.x * cos(at) - m.y * sin(at)), m.x * sin(at) + m.y * cos(at), n.z);
    n.z += rise * power * r * .3;
  } else {
    if (kind.x > 3.5 && kind.x < 4.5) p.y -= max(0., -.55 - p.z) * mood.y * .75;
    if (kind.x > 1.5 && kind.x < 2.5) {
      // Legs swing down and forward, the shin further than the thigh.
      float a = mood.z * (1.15 + .75 * smoothstep(.4, .8, kind.y)) + .06 * sin(w - 1.) * power;
      vec2 h = p.yz - vec2(-.035, .18);
      p.yz = vec2(-.035, .18) + vec2(h.x * cos(a) - h.y * sin(a), h.x * sin(a) + h.y * cos(a));
      n.yz = vec2(n.y * cos(a) - n.z * sin(a), n.y * sin(a) + n.z * cos(a));
    }
    // A slow wave runs down the tail, which swings wide in a turn. The head looks where it is going.
    float tail = max(0., p.z - .22), neck = max(0., -.16 - p.z);
    p.x += (sin(uClock * 1.7 + ph * .1 - p.z * 3.2) * .13 + mood.x * .24) * tail * tail;
    p.y += (sin(w - p.z * 2.4) * .11 * power + .02 * sin(uClock * 1.1 - p.z * 2.)) * tail;
    p.x += mood.x * neck * neck * 1.1;
    // The body heaves against the wings and the head stays level.
    p.y += .05 * up * power * smoothstep(.12, .42, neck);
    p.y -= .02 * mood.y * smoothstep(.1, .4, neck);
  }
  p.y -= .05 * up * power;
}
`
const flyerLook = /* glsl */ `
vec3 flyer(vec3 N, vec3 V, vec4 kind, vec3 L, float y, float tone) {
  bool wing = kind.x > .5 && kind.x < 1.5, vane = kind.x > 4.5 && kind.x < 5.5, thin = wing || vane;
  bool claw = (kind.x > 1.5 && kind.x < 4.5 && kind.z > .5), horn = kind.x > 2.5 && kind.x < 3.5 && !claw;
  if (thin && dot(N, V) < 0.) N = -N;
  vec3 hide = mix(vec3(.17, .15, .17), vec3(.25, .15, .11), tone), skin = mix(vec3(.54, .33, .23), vec3(.46, .21, .14), tone);
  float bone = wing ? kind.z : 0., px = fwidth(L.z) + fwidth(L.x) + fwidth(L.y), gloss = .05;
  vec3 col;
  if (wing) {
    // Skin between the fingers: branching veins, darker toward the edge, blotched near the body.
    float run = L.z * 34. + sin(abs(L.x) * 21.) * 1.6 + sin(L.z * 47. + abs(L.x) * 30.) * .5;
    float vein = pow(1. - abs(sin(run)), 10.) * smoothstep(.02, .004, px) * (1. - bone);
    float blot = smoothstep(.1, .9, sin(L.x * 23. + 1.) * sin(L.z * 19. + abs(L.x) * 9.));
    col = skin * (.72 + .40 * kind.y) * (1. - .30 * blot) * (1. - .45 * vein);
    col = mix(col, hide, bone * .85);
  } else if (vane) col = mix(hide, skin, smoothstep(.02, .06, abs(L.x))) * (.8 + .3 * sin(abs(L.x) * 190. - L.z * 60.) * smoothstep(.012, .004, px));
  else if (claw || horn) { col = mix(vec3(.16, .11, .09), vec3(.66, .54, .40), claw ? .35 + .4 * step(2.5, kind.x) : kind.y); gloss = .22; }
  else {
    // Scales in staggered rows, bars across the back, and a pale belly.
    vec2 g = vec2(L.z * 62., atan(L.x, L.y + .01) * 7.);
    g.y += .5 * mod(floor(g.x), 2.);
    vec2 f = fract(g) - vec2(.35, .5);
    float scale = mix(1., .72 + .55 * smoothstep(.62, .15, length(f)), smoothstep(.012, .003, px));
    float bars = smoothstep(.1, .7, sin(L.z * 26. + cos(L.x * 30.))) * smoothstep(-.02, .05, L.y);
    col = hide * scale * (1. + .75 * smoothstep(.15, -.7, N.y)) * (1. - .42 * bars);
    col = mix(col, skin * .8, smoothstep(-.03, -.075, L.y) * .55);
    gloss = .09 * scale;
  }
  float sunD = sunDepth(y), skyD = skyDepth(y);
  float thru = thin ? (clamp(-dot(N, uKey), 0., 1.) * .5 + pow(clamp(dot(-V, uKey), 0., 1.), 3.)) * (1. - bone * .85) : 0.;
  vec3 c = col * (uKeyColor * clamp(dot(N, uKey) * .85 + .15, 0., 1.) * .24 * sunD + uAmbient * (.55 + .25 * N.y) * skyD + murk(y) * 1.2);
  c += vec3(1., .46, .24) * col * uKeyColor * thru * .26 * sunD;
  c += uKeyColor * pow(clamp(dot(N, normalize(V + uKey)), 0., 1.), 34.) * gloss * sunD;
  return c + uHorizon * pow(1. - abs(dot(N, V)), 4.) * .2 * skyD;
}
`
/** Dragon-like flyers that keep a Floater company. Their paths come from the clock alone. */
export const flyerVertex = /* glsl */ `
in vec4 aKind; in vec4 aBird; in float aPair;
out vec3 vL; out vec3 vWorld; out vec3 vN; out vec4 vKind; out float vTone;
uniform float uClock; uniform float uSize;
uniform float uHome; uniform vec4 uMob; uniform vec4 uYou; uniform float uSwoop; uniform mat3 uYourTurn; uniform float uDance;
${pose}
vec3 path(float t) {
  float g = aBird.x * 6.283, way = aBird.y > .45 ? 1. : -1.;
  float a = g + way * t * (26. / uSize) * (.7 + .5 * aBird.z);
  float out_ = 1.22 + .85 * aBird.y + .16 * sin(t * .11 + g * 3.);
  // Home for the night, in among the tentacles.
  float k = smoothstep(aBird.z * .5, aBird.z * .5 + .5, uHome);
  out_ = mix(out_, .50 + .28 * aBird.y, k);
  vec3 p = vec3(cos(a) * out_, mix(-.55 + 1.25 * aBird.z + .20 * sin(t * .17 + g * 5.), -1. - .75 * aBird.z, k), sin(a) * out_) * uSize;
  // Round and round whatever has come too close, each darting in by turns.
  float m = smoothstep(aBird.x * .4, aBird.x * .4 + .6, uMob.w), b = t * (1.1 + aBird.y) * way + g;
  float dart = 90. + 170. * (.5 + .5 * sin(t * 1.3 + g * 3.));
  p = mix(p, uMob.xyz + vec3(cos(b) * dart, sin(t * .9 + g * 2.) * 70. + 30., sin(b) * dart), m);
  // Some of them see you round.
  if (aBird.x < .45) {
    float side = aBird.y > .5 ? 1. : -1.;
    vec3 slot = vec3(side * (62. + 150. * aBird.z), 6. + 26. * sin(t * .5 + g), -20. - 90. * aBird.x + 12. * sin(t * .8 + g));
    p = mix(p, uYou.xyz + uYourTurn * slot, uYou.w * smoothstep(0., .5, uYou.w));
  }
  // Too fast near the nest: they cut across your nose.
  if (aBird.x > .45 && aBird.x < .85) {
    float s = t * 1.5 + g * 4.;
    p = mix(p, uYou.xyz + uYourTurn * vec3(sin(s) * 190., cos(s * 1.7) * 46. + 20., -130. + cos(s) * 60.), uSwoop);
  }
  // Two lock claws and fall, spinning, and part at the last moment.
  if (aPair > 0. && uDance >= 0.) {
    float w = smoothstep(0., .22, uDance) * smoothstep(1., .82, uDance), d = smoothstep(.2, .85, uDance);
    float spin = t * 4.2 + aPair * 3.1416;
    p = mix(p, vec3(1.55 * uSize + cos(spin) * aBird.w * .75, (.7 - 2.1 * d) * uSize, sin(spin) * aBird.w * .75), w);
  }
  return p;
}
void main() {
  vec3 here = path(uClock), next = path(uClock + .5), f = normalize(next - here + vec3(0., 0., -.01));
  vec3 bend = normalize(path(uClock + 1.) - next) - f;
  vec3 up = normalize(vec3(0., 1., 0.) + bend * 9.), side = normalize(cross(f, up));
  up = cross(side, f);
  // Beats for a while, then sails. Steep falls are made with the wings drawn in.
  float flap = max(smoothstep(-.5, .5, sin(uClock * .45 + aBird.x * 40.)), smoothstep(.05, .4, f.y));
  float cross_ = max(uMob.w, aBird.x > .45 && aBird.x < .85 ? uSwoop : 0.);
  float tuck = smoothstep(.45, .85, -f.y);
  vec3 q = position, n = normal;
  pose(q, n, aKind, uClock * (3.4 - aBird.w * .03) + aBird.x * 60., (.08 + .92 * flap) * (1. - .8 * tuck),
    vec4(clamp(dot(bend, side) * 3., -1., 1.), cross_ * (.5 + .5 * sin(uClock * 5. + aBird.x * 50.)), max(cross_ * .7, aPair > 0. && uDance > 0. ? 1. : 0.), tuck));
  mat3 to = mat3(side, up, -f);
  vWorld = (modelMatrix * vec4(here + to * q * aBird.w, 1.)).xyz;
  vN = to * normalize(n);
  vL = position; vKind = aKind; vTone = fract(aBird.x * 7.);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`
export const flyerFragment = /* glsl */ `
precision highp float;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec4 vKind; in float vTone;
out vec4 outColor;
${airGLSL}
${flyerLook}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vWorld);
  vec3 c = flyer(N, V, vKind, vL, vWorld.y, vTone);
  if (vKind.x > 5.5) c = mix(vec3(.02), vec3(1.1, .62, .16), smoothstep(.0030, .0060, abs(vL.z + .60))) * (uAmbient * .8 + uKeyColor * .06) + vec3(.6) * pow(max(0., dot(reflect(-V, N), uKey)), 20.);
  outColor = vec4(c, 1.);
}
`

/** Hunters: the same family, larger, with embers for eyes. */
export const hunterVertex = /* glsl */ `
in vec3 aPhase; in vec4 aMood; in vec4 aKind;   // where in its wingbeat, how hard it beats, and what it carries
out vec3 vL; out float vCarry; out vec3 vWorld; out vec3 vN; out vec4 vKind; out float vGape;
uniform float uClock;
${pose}
void main() {
  vec3 p = position, n = normal;
  vL = p; vKind = aKind; vCarry = aPhase.z; vGape = aMood.y;
  pose(p, n, aKind, aPhase.x, aPhase.y, aMood);
  vec4 w = modelMatrix * instanceMatrix * vec4(p * 60., 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * n);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const hunterFragment = /* glsl */ `
precision highp float;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec4 vKind; in float vCarry; in float vGape;
out vec4 outColor;
uniform float uClock;
${airGLSL}
${flyerLook}
void main() {
  vec3 N = normalize(vN), V = normalize(cameraPosition - vWorld);
  vec3 c = flyer(N, V, vKind, vL, vWorld.y, 1.);
  // Up in the light they are dark shapes against the cloud.
  c *= mix(vec3(1.), vec3(.19, .12, .11), smoothstep(-2300., -900., vWorld.y));
  bool wing = vKind.x > .5 && vKind.x < 1.5;
  float run = wing ? vKind.z * pow(max(0., sin(vKind.y * 9. - uClock * 4.)), 10.) : 0.;
  // Heat shows in the throat when the jaw opens.
  float skull = step(vL.z, -.5) * step(vKind.x, 4.5) * (1. - step(.5, vKind.z));
  float throat = skull * smoothstep(.052, .040, vL.y) * (vKind.x > 3.5 ? smoothstep(.034, .040, vL.y) : 1.) * smoothstep(.045, .02, abs(vL.x)) * vGape;
  c += vec3(2.6, 1.5, .45) * vCarry * exp(-dot(vL - vec3(0., -.05, -.45), vL - vec3(0., -.05, -.45)) * 26.);
  c += vec3(1.3, .30, .07) * run * .5 + vec3(1.7, .36, .06) * throat;
  if (vKind.x > 5.5) c = vec3(2.8, .85, .15) * mix(.12, 1., smoothstep(.0018, .0036, abs(vL.z + .60)));
  outColor = vec4(c, 1.);
}
`
