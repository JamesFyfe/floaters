import { airGLSL } from './common.ts'

export const floaterVertex = /* glsl */ `
in vec4 aKind;
out vec3 vL; out vec3 vWorld; out vec3 vN; out vec4 vKind;
uniform float uClock; uniform float uSpread; uniform vec4 uReach; uniform float uRung; uniform float uLost; uniform float uSplit;
void main() {
  vec3 p = position;
  vL = p; vKind = aKind;
  float t = uClock, s = aKind.y;
  // She breathes: wider and flatter, then narrower and taller.
  float breath = sin(t * .5);
  if (aKind.x < .5) {
    float ripple = sin(atan(p.z, p.x) * 3. + t * .33) * .006;
    p.xz *= 1. + breath * .018 + ripple;
    p.y *= 1. - breath * .022;
    // Struck like a drum: rings run out from the crown.
    p *= 1. + sin(aKind.y * 24. - uRung * 11.) * exp(-uRung * 1.3) * .022;
    p.xz *= 1. + uSplit * .07 * smoothstep(0., .4, aKind.y) * smoothstep(1., .6, aKind.y);
  } else if (aKind.x > 1.5) {
    float loose = s * s * min(1.6, .055 / max(aKind.w, .012) * .5 + .5);
    p.x += (sin(t * .42 + aKind.z - s * 4.2) * .15 + sin(t * .9 + aKind.z * 2. - s * 9.) * .035) * loose;
    p.z += (cos(t * .37 + aKind.z * 1.7 - s * 3.8) * .15 + .18) * loose;
    p.y += sin(t * .5 + aKind.z) * .03 * loose;
    // Spread to feed, curled when full.
    float curl = 1. - uSpread;
    p.xz += normalize(p.xz + 1e-4) * (uSpread - .4) * .46 * s * s;
    p.y = mix(p.y, -.62 + (p.y + .62) * .46, curl * smoothstep(0., .6, s));
    p.xz += vec2(sin(s * 15. + aKind.z), cos(s * 15. + aKind.z)) * .075 * curl * s;
    // The nearest feel for you.
    vec3 to = uReach.xyz - p;
    float close = uReach.w * exp(-dot(to, to) * 5.) * s;
    p += to * clamp(close * 1.1, 0., .82);
    // Those let go of are drawn up into the root until they grow back.
    float gone = smoothstep(uLost + .001, uLost - .04, fract(aKind.z * 1.73));
    p = mix(p, vec3(0., -.8, 0.), gone * step(.001, uLost));
  }
  vec4 w = modelMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * normal;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const floaterFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec4 vKind;
out vec4 outColor;
uniform sampler3D uNoise;
uniform float uSplit; uniform float uClock; uniform float uHue; uniform float uSize; uniform mat3 uTurn;
${airGLSL}
float line(float n, float thin) { return pow(1. - abs(n * 2. - 1.), thin); }
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  float far = distance(cameraPosition, vWorld), close = 1. - smoothstep(600., 5000., far);
  bool bag = vKind.x < .5, root = vKind.x > .5 && vKind.x < 1.5;
  float az = atan(vL.z, vL.x), seam = 1. - pow(abs(cos(az * 9.)), .5);
  float n1 = texture(uNoise, vL * vec3(.55, .55, .55) + uHue).r;
  float n2 = texture(uNoise, vL * 2.1 + uHue).g;
  float n3 = texture(uNoise, vL * 7.).g;
  vec3 col; float gloss, thin, web_ = 0.;
  if (bag) {
    // Mother-of-pearl skin over warm gas: rose and amber, paler toward the crown.
    vec3 rose = vec3(.62, .30, .27), amber = vec3(.66, .37, .14), pearl = vec3(.84, .65, .56);
    float up = smoothstep(-.1, .75, vL.y);
    float patch_ = smoothstep(.46, .66, n1 + (n2 - .4) * .45);
    col = mix(rose, amber, patch_);
    col = mix(col, pearl, up * .50 + .14);
    col = mix(col, vec3(.15, .060, .020), smoothstep(.50, .72, n2) * patch_ * .34);
    // Veins branch away from the seams.
    float web = line(texture(uNoise, vL * 1.35 + .27 + (n2 - .5) * .06).r * 1.0 - .08, 22.) + line(texture(uNoise, vL * 3.1 + .6 + (n3 - .5) * .03).r - .08, 26.) * .7 * close;
    web_ = web;
    col = mix(col, vec3(.15, .028, .030), clamp(web, 0., 1.) * .5);
    float groove = smoothstep(.38, .95, seam) * smoothstep(1., .92, vKind.y) * smoothstep(.02, .14, vKind.y);
    col = mix(col, vec3(.085, .028, .034), groove * .92);
    col = mix(col, vec3(.24, .10, .095), smoothstep(.86, 1., vKind.y));
    col *= .82 + .4 * n3 * close + .10 * (1. - close);
    gloss = 1. - groove * .8; thin = 1. - groove;
  } else {
    float s = vKind.y;
    col = mix(vec3(.150, .058, .056), vec3(.32, .155, .125), smoothstep(.3, .75, n2 + n3 * .3));
    col = mix(col, root ? vec3(.34, .18, .05) : vec3(.42, .25, .19), root ? smoothstep(.5, .7, n1) * .6 : s * .6);
    col *= .62 + .65 * n3;
    gloss = .35; thin = root ? .1 : .35 + s * .5;
    // The bag's own shadow falls on what hangs under it.
    float under = smoothstep(-.45, -1.25, vL.y);
    col *= mix(.55, 1., under);
  }
  if (close > 0.) {
    // Fine wrinkles, running round the ribs.
    float e = .004, h0 = texture(uNoise, vL * vec3(5., 13., 5.)).g;
    vec3 On = normalize(transpose(uTurn) * N);
    vec3 t1 = normalize(cross(On, vec3(.3, 1., .2))), t2 = cross(On, t1);
    float gx = texture(uNoise, (vL + t1 * e) * vec3(5., 13., 5.)).g - h0, gy = texture(uNoise, (vL + t2 * e) * vec3(5., 13., 5.)).g - h0;
    N = normalize(N - uTurn * (t1 * gx + t2 * gy) * (bag ? 1.1 : 2.6) * close);
  }
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float nl = dot(N, uKey), ndv = clamp(dot(N, V), 0., 1.), mu = clamp(dot(-V, uKey), 0., 1.);
  vec3 c = col * uKeyColor * clamp((nl + .25) / 1.25, 0., 1.) * .125 * sunD;
  // Seams are folds: little light finds its way in.
  float fold = bag ? 1. - .7 * smoothstep(.15, .9, seam) : .85;
  c *= mix(1., fold, .6);
  c += col * (uAmbient * (.36 + .26 * N.y) + uHorizon * vec3(1., .80, .60) * .10 * (1. - N.y)) * skyD * fold;
  c += col * murk(vWorld.y);
  // Sun through the gas: she lights up like a paper lantern when it is behind her.
  vec3 lantern = mix(vec3(1., .40, .16), vec3(1., .60, .22), n1);
  float through = clamp(-nl * .6 + .4, 0., 1.) * (.20 + 1.0 * pow(mu, 3.));
  if (bag) c += lantern * uKeyColor * through * thin * sunD * (.004 + .040 * smoothstep(.46, .74, n1 + (n2 - .4) * .3)) * (.3 + .7 * ndv) * (1. - .75 * clamp(web_, 0., 1.));
  else c += vec3(.9, .35, .22) * uKeyColor * pow(mu, 3.) * thin * .035 * sunD;
  // Oily sheen and wet highlights.
  vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .30, .58) + ndv * 1.15 + n1 * 1.2 + uHue));
  if (bag) c += film * vec3(1., .92, .95) * (uHorizon * skyD * .16 + uKeyColor * max(nl, 0.) * sunD * .03) * pow(1. - ndv, 1.2) * thin;
  // The bright sky above slides over her wet skin.
  float skyward = max(0., reflect(-V, N).y);
  c += (uHorizon * skyD * .60 + uKeyColor * sunD * .02) * pow(skyward, 2.5) * (.10 + .5 * pow(1. - ndv, 3.)) * gloss * (.6 + .8 * n3);
  float shine = clamp(dot(N, normalize(V + uKey)), 0., 1.);
  c += uKeyColor * (pow(shine, 40.) * .10 + pow(shine, 260.) * .5) * gloss * sunD;
  c += (uHorizon * skyD + uKeyColor * .08 * sunD) * pow(1. - ndv, 3.5) * .26 * gloss;
  // At night the gas glows from inside, slowly brightening and fading.
  float night = 1. - uDay;
  float pulse = .6 + .4 * sin(uClock * .5 + vL.y * 2.);
  if (bag) c += mix(vec3(.95, .42, .14), vec3(.20, .75, .62), smoothstep(-.3, .6, vL.y) * .5) * thin * (.06 + .30 * smoothstep(.4, .7, n1)) * pulse * night * (.4 + .6 * ndv);
  else c += vec3(.20, .80, .66) * pow(max(0., sin(vKind.y * 26. - uClock * .9 + vKind.z)), 12.) * night * .5;
  // Opening: the seams part and light comes out.
  if (bag) c += vec3(1.9, .95, .32) * uSplit * smoothstep(.55, .95, seam) * smoothstep(.95, .6, vKind.y) * (.7 + .3 * sin(uClock * 2.));
  outColor = vec4(c, 1.);
}
`

const flyerLook = /* glsl */ `
vec3 flyer(vec3 N, vec3 V, vec4 kind, float y, float tone) {
  bool wing = kind.x > .5;
  if (wing && dot(N, V) < 0.) N = -N;
  vec3 hide = mix(vec3(.16, .15, .16), vec3(.24, .16, .12), tone), skin = mix(vec3(.50, .33, .25), vec3(.42, .22, .16), tone);
  vec3 col = wing ? mix(skin * (.75 + .35 * kind.y), hide, kind.z * .85) : hide * (1. + .5 * smoothstep(.1, -.6, N.y));
  float sunD = sunDepth(y), skyD = skyDepth(y);
  float thru = wing ? (clamp(-dot(N, uKey), 0., 1.) * .5 + pow(clamp(dot(-V, uKey), 0., 1.), 3.)) * (1. - kind.z * .85) : 0.;
  vec3 c = col * (uKeyColor * clamp(dot(N, uKey) * .85 + .15, 0., 1.) * .24 * sunD + uAmbient * (.55 + .25 * N.y) * skyD + murk(y) * 1.2);
  c += vec3(1., .52, .30) * uKeyColor * thru * .10 * sunD;
  c += uKeyColor * pow(clamp(dot(N, normalize(V + uKey)), 0., 1.), 30.) * .05 * sunD;
  return c + uHorizon * pow(1. - abs(dot(N, V)), 4.) * .2 * skyD;
}
`
/** Dragon-like flyers that keep a Floater company. Their paths come from the clock alone. */
export const flyerVertex = /* glsl */ `
in vec4 aKind; in vec4 aBird; in float aPair;
out vec3 vWorld; out vec3 vN; out vec4 vKind; out float vTone;
uniform float uClock; uniform float uSize;
uniform float uHome; uniform vec4 uMob; uniform vec4 uYou; uniform float uSwoop; uniform mat3 uYourTurn; uniform float uDance;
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
  float glide = smoothstep(-.5, .5, sin(uClock * .45 + aBird.x * 40.));
  float beat = sin(uClock * (3.4 - aBird.w * .03) + aBird.x * 60.);
  float s = aKind.x > .5 ? aKind.y : 0.;
  float a = s * (.16 + beat * .75 * glide) - s * s * beat * .25 * glide;
  vec3 q = position;
  q.y += abs(position.x) * a - (aKind.x < .5 ? beat * .03 * glide : 0.);
  q.x *= 1. - .22 * s * abs(beat) * glide;
  if (aKind.x < .5) q.x += sin(uClock * 2.1 + aBird.x * 30. - aKind.y * 5.) * .10 * smoothstep(.4, 1., aKind.y);
  mat3 to = mat3(side, up, -f);
  vWorld = (modelMatrix * vec4(here + to * q * aBird.w, 1.)).xyz;
  vN = to * normalize(normal + vec3(-sign(position.x) * a * 1.2, 0., 0.) * step(.5, aKind.x));
  vKind = aKind; vTone = fract(aBird.x * 7.);
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
}
`
export const flyerFragment = /* glsl */ `
precision highp float;
in vec3 vWorld; in vec3 vN; in vec4 vKind; in float vTone;
out vec4 outColor;
${airGLSL}
${flyerLook}
void main() { outColor = vec4(flyer(normalize(vN), normalize(cameraPosition - vWorld), vKind, vWorld.y, vTone), 1.); }
`

/** Hunters: the same family, larger, with embers for eyes. */
export const hunterVertex = /* glsl */ `
in vec3 aPhase; in vec4 aKind;   // where in its wingbeat, how hard it beats, and what it carries
out vec3 vL; out float vCarry; out vec3 vWorld; out vec3 vN; out vec4 vKind;
uniform float uClock;
void main() {
  vec3 p = position; vL = p; vKind = aKind;
  float s = aKind.x > .5 ? aKind.y : 0., t = aPhase.x;
  float beat = sin(t - s * .9), a = s * (.12 + beat * .62 * aPhase.y) - s * s * beat * .2 * aPhase.y;
  vCarry = aPhase.z;
  p.y += abs(p.x) * a - (aKind.x < .5 ? sin(t) * .03 : 0.);
  if (aKind.x < .5) { p.x += sin(uClock * 3. + aPhase.x * .1 - aKind.y * 5.) * .12 * smoothstep(.4, 1., aKind.y); }
  vec4 w = modelMatrix * instanceMatrix * vec4(p * 60., 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * (normal + vec3(-sign(position.x) * a * 1.2, 0., 0.) * step(.5, aKind.x)));
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const hunterFragment = /* glsl */ `
precision highp float;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec4 vKind; in float vCarry;
out vec4 outColor;
uniform float uClock;
${airGLSL}
${flyerLook}
void main() {
  vec3 c = flyer(normalize(vN), normalize(cameraPosition - vWorld), vKind, vWorld.y, 1.);
  // Up in the light they are dark shapes against the cloud.
  c *= mix(vec3(1.), vec3(.13, .08, .08), smoothstep(-2300., -900., vWorld.y));
  float eyes = vKind.x < .5 ? smoothstep(.022, .008, length(vec2(vL.z + .53, abs(vL.x) - .036))) * step(0., vL.y) : 0.;
  float run = vKind.x > .5 ? vKind.z * pow(max(0., sin(vKind.y * 9. - uClock * 4.)), 10.) : 0.;
  c += vec3(2.6, 1.5, .45) * vCarry * exp(-dot(vL - vec3(0., -.05, -.45), vL - vec3(0., -.05, -.45)) * 26.);
  outColor = vec4(c + vec3(2.4, .62, .12) * eyes + vec3(1.3, .30, .07) * run * .5, 1.);
}
`

/** Golden specks that stream round each Floater. */
export const speckVertex = /* glsl */ `
in vec4 aSeed;
out float vA; out float vTone;
uniform float uClock; uniform float uSize; uniform float uPx;
void main() {
  float k = floor(aSeed.w * 5.), t = uClock;
  // Five loose streams, each winding its own way.
  float a = k * 1.7 + aSeed.x * 2.6 + t * (9. + 3. * k) / uSize;
  float r = 1.10 + .20 * k * .5 + .16 * sin(a * 2.3 + k) + (aSeed.y - .5) * .5 * aSeed.z;
  float y = -.75 + .32 * k + .28 * sin(a * 1.4 + k * 2.) + (aSeed.z - .5) * .42;
  vec3 p = vec3(cos(a) * r, y, sin(a) * r) * uSize;
  p += vec3(sin(t * .7 + aSeed.y * 40.), sin(t * .9 + aSeed.z * 40.), cos(t * .8 + aSeed.x * 40.)) * 9.;
  vec4 v = modelViewMatrix * vec4(p, 1.);
  float d = -v.z;
  vA = smoothstep(9000., 3500., d) * smoothstep(8., 40., d) * sin(aSeed.x * 3.14);
  vTone = aSeed.y;
  gl_Position = projectionMatrix * v;
  gl_PointSize = clamp((3. + 6. * aSeed.z * aSeed.z) * 900. / max(d, 1.), 1.8, 14.) * uPx;
}
`
export const speckFragment = /* glsl */ `
precision highp float;
in float vA; in float vTone;
out vec4 outColor;
uniform float uClock;
${airGLSL}
void main() {
  float r = length(gl_PointCoord - .5) * 2.;
  float a = smoothstep(1., .55, r) * vA;
  if (a < .02) discard;
  vec3 c = mix(vec3(.72, .36, .07), vec3(.95, .62, .22), vTone) * (uKeyColor * .17 + uAmbient * .6);
  c += vec3(1., .72, .30) * (1. - uDay) * .7 + uKeyColor * pow(.5 + .5 * sin(uClock * 3. + vTone * 60.), 20.) * .12;
  outColor = vec4(c * a, a);
}
`
