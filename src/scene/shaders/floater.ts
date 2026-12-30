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
    // A slow swell climbs from the root to the crown, and her ribs fill one after another.
    p.xz *= 1. + .013 * sin(p.y * 4.5 - t * .8) * smoothstep(0., .3, aKind.y) + .007 * sin(floor(atan(p.z, p.x) * 2.8648 + 9.) * 2.4 + t * .7) * sin(aKind.y * 3.1416);
    // Struck like a drum: rings run out from the crown.
    p *= 1. + sin(aKind.y * 24. - uRung * 11.) * exp(-uRung * 1.3) * .022;
    p.xz *= 1. + uSplit * .07 * smoothstep(0., .4, aKind.y) * smoothstep(1., .6, aKind.y);
  } else if (aKind.x > 1.5) {
    // What she catches is passed up inside the tentacles, in lumps.
    if (aKind.w < 1.) p += normal * aKind.w * .55 * (1. - s) * pow(max(0., sin(s * 11. + t * .9 + aKind.z)), 10.) * smoothstep(.05, .2, s);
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
    if (vKind.w > 1.) {
      // The frilled arms: thin and pale, flushed along the middle.
      float edge = clamp((vKind.w - 1.1) / .8, 0., 1.);
      col = mix(vec3(.50, .17, .15), vec3(.92, .62, .50), edge * .75 + .15) * (.8 + .35 * n3);
      thin = 1.4; gloss = .25;
    }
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
