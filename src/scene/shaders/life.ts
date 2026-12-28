import { airGLSL } from './common.ts'
import { eyeRadius, eyeSpot, padZ } from '../../game/giantShape.ts'

export const giantVertex = /* glsl */ `
in vec4 aKind;
out vec3 vLocal; out vec3 vWorld; out vec3 vN; out vec3 vObjN; out vec4 vKind;
uniform float uClock; uniform float uAlarm; uniform float uFurl;
void main() {
  vec3 p = position;
  vec3 n = normal;
  vLocal = p;
  float u = (p.z + 1500.) / 3000.;
  float swim = sin(uClock * .42 - p.z * .0021) * 40. * (.25 + 2.4 * u * u);
  if (aKind.x > .5 && aKind.x < 1.5) {
    float s = aKind.y;
    // Asleep, the fins are wrapped in against the body.
    p.x = mix(p.x, sign(p.x) * min(abs(p.x), 420. - 120. * abs(aKind.z - .4)), uFurl * .92);
    float beat = uClock * (.36 + uAlarm * .3) - s * 2.3 - aKind.z * 5.;
    p.y += sin(beat) * s * s * 360. + sin(beat * .5) * s * 26.;
    // The edge ripples as air slides off it.
    p.y += sin(p.z * .017 - uClock * 2.1 + s * 3.) * s * (5. + 9. * s) * (1. - uFurl);
    n = normalize(n + vec3(-aKind.w * cos(beat) * s * .35, 0., 0.));
    swim = sin(uClock * .42 - (-1500. + aKind.z * 3000.) * .0021) * 40. * (.25 + 2.4 * aKind.z * aKind.z);
  } else if (aKind.x > 1.5 && aKind.x < 2.5) {
    float s = aKind.y * (1. - uFurl);
    // Asleep, they lie drawn up against the belly.
    float up = uFurl * step(.001, aKind.y);
    p.y = mix(p.y, max(p.y, -340. * (1. - u * .6)), up);
    p.x += sin(uClock * .31 + aKind.z - s * 3.4) * s * 120.;
    p.z += cos(uClock * .27 + aKind.z * 2. - s * 2.8) * s * 95.;
  } else if (aKind.x > 2.5) {
    p.x += sin(uClock * .9 + aKind.z + p.z * .01) * aKind.y * aKind.y * 2.2;
  }
  if (aKind.x < .5) {
    // Breathing: the belly and flanks fill and empty.
    float breath = sin(uClock * .4189 - 1.2);
    p.xy *= 1. + .022 * breath * smoothstep(.45, -.3, n.y) * smoothstep(0., .2, u) * smoothstep(.85, .5, u);
  }
  p.y += swim;
  vec4 w = modelMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  vN = mat3(modelMatrix) * n;
  vObjN = n;
  vKind = aKind;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
}
`

export const giantFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vLocal; in vec3 vWorld; in vec3 vN; in vec3 vObjN; in vec4 vKind;
out vec4 outColor;
uniform sampler3D uNoise;
uniform float uClock; uniform float uGlow; uniform float uEye; uniform float uSang; uniform float uCalm; uniform float uDark; uniform float uShape;
uniform mat3 uTurn; uniform float uPale; uniform vec3 uLook; uniform vec3 uCraft; uniform vec3 uGlowTint; uniform float uScale;
${airGLSL}

float bumpAt(vec3 p, float far) {
  // Up close, keep the texture crisp even where it is seen edge on, and add pores.
  float near = 1. - smoothstep(120., 600., far), keen = -1.8 * near;
  float a = texture(uNoise, p / 900.).r;
  float d = near > 0. ? (texture(uNoise, p / 9. + .1, keen).g * .7 + texture(uNoise, p / 2.6 + .4, keen).g * .5) * near : 0.;
  float b = texture(uNoise, p / 170. + .3).g;
  float c = texture(uNoise, p / 31. + .7, keen).g * (1. - near * .45) * (1. - smoothstep(500., 2200., far));
  return a * .8 + b * .42 + c * .22 + d * .12;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float far = distance(cameraPosition, vWorld);
  vec3 N = normalize(vN);
  vec3 L = vLocal;
  float kind = vKind.x;
  bool body = kind < .5, fin = kind > .5 && kind < 1.5, tendril = kind > 1.5 && kind < 2.5, garden = kind > 2.5;
  bool frond = tendril && vKind.w > .5;
  float barb = frond ? vKind.w - 1. : 0.;
  // Fronds are feathers: bare gaps between the barbs.
  if (frond && barb > .16 && far < 5000. && sin(vKind.y * 330. - barb * 3.) < -.25 + smoothstep(5000., 1500., far) * .15 - .9 * smoothstep(1500., 5000., far)) discard;

  // Skin relief from noise at three sizes, so there is always something smaller to see.
  float h = bumpAt(L, far);
  float around = atan(vObjN.y, abs(vObjN.x) + 1e-4);
  float belly = smoothstep(.05, -.55, vObjN.y);
  float pleat = body ? sin(atan(L.y, abs(L.x)) * 46. + sin(L.z * .004) * 1.4) * belly * smoothstep(700., -900., L.z) : 0.;
  // Ribs fan out along each fin and fork toward its edge.
  float ribs = (L.z * .021 + vKind.y * 5.) + h * .7;
  float veins = fin ? max(pow(1. - abs(sin(ribs)), 9.), pow(1. - abs(sin(ribs * 2.03 + 1.)), 12.) * smoothstep(.25, .7, vKind.y)) : 0.;
  // Relief: the slope of the noise across the skin, taken in her own frame so it never shimmers.
  if (!garden && !tendril) {
    vec3 On = normalize(vObjN);
    vec3 t1 = normalize(cross(On, abs(On.y) < .9 ? vec3(0., 1., 0.) : vec3(1., 0., 0.))), t2 = cross(On, t1);
    float e = mix(1.6, 14., smoothstep(200., 3000., far));
    float gx = (bumpAt(L + t1 * e, far) - h) / e, gy = (bumpAt(L + t2 * e, far) - h) / e;
    float strength = mix(5.5, 17., smoothstep(200., 3000., far));
    vec3 slope = (t1 * gx + t2 * gy) * strength;
    float s = atan(L.y, abs(L.x));
    slope += cross(On, vec3(0., 0., 1.)) * sign(L.x) * cos(s * 46. + sin(L.z * .004) * 1.4) * belly * (body ? smoothstep(700., -900., L.z) : 0.) * .32;
    N = normalize(N - uTurn * slope);
  }
  h += pleat * .10 - veins * .06;

  vec3 back = vec3(.085, .075, .225), flank = vec3(.30, .070, .18), under = vec3(.92, .70, .60), dark = vec3(.030, .028, .085);
  vec3 col = mix(flank, back, smoothstep(.1, .85, vObjN.y));
  col = mix(col, under, belly * .85);
  float mottle = texture(uNoise, L / vec3(560., 420., 1500.)).r;
  col = mix(col, dark, smoothstep(.46, .70, mottle) * .75 * (1. - belly));
  // Pale rosettes along the back, like a whale shark's, larger toward the middle.
  if (body) {
    vec2 g = vec2(L.z / 74., atan(L.y, abs(L.x)) * 8.5);
    g.x += .5 * mod(floor(g.y), 2.);
    float rand = fract(sin(dot(floor(g), vec2(12.99, 78.23))) * 43758.5);
    float r0 = length(fract(g) - .5 - (rand - .5) * .3);
    float spot = smoothstep(.12 + .20 * rand, .06 + .16 * rand, r0) * (.35 + .65 * rand);
    col = mix(col, vec3(.70, .56, .74), spot * .62 * smoothstep(-.05, .45, vObjN.y));
    // A soft lighter edge where dark back meets pale belly.
    col = mix(col, vec3(.86, .34, .30), exp(-pow((vObjN.y + .22) * 5.5, 2.)) * .55);
  }
  // Color drifts over her like cloud shadow, quicker when she sings.
  float drift = texture(uNoise, L / vec3(1100., 1100., 1700.) + vec3(0., uClock * .006, -uClock * .022)).r;
  float flush = smoothstep(.56, .78, drift) * (1. - uDark);
  if (body) col = mix(col, mix(vec3(.05, .20, .34), vec3(.42, .10, .34), smoothstep(-.1, .5, sin(uClock * .13 + L.z * .0011))), flush * .55 * (1. - belly * .7));
  // The face: a long seam of a mouth with pale lips, and gills that open as she breathes.
  float mouth = 0., slits = 0., gill = 0.;
  if (body && uDark < .5) {
    float side = atan(L.y, abs(L.x));
    float seam = -.30 - .16 * smoothstep(-1480., -1180., L.z) + .12 * smoothstep(-1230., -1090., L.z);
    float len = smoothstep(-1075., -1110., L.z);
    mouth = smoothstep(.022, .006, abs(side - seam)) * len;
    float lips = smoothstep(.085, .03, abs(side - seam)) * len * (1. - mouth);
    col = mix(col, vec3(.95, .66, .60), lips * .55);
    float open = .5 + .5 * sin(uClock * .4189 - 1.2);
    float gz = (L.z + 1010. + side * side * 70.) / 38.;
    float in_ = smoothstep(-2.6, -2.3, gz) * smoothstep(2.6, 2.3, gz) * smoothstep(-.62, -.45, side) * smoothstep(.36, .2, side);
    float g = abs(fract(gz) - .5);
    slits = smoothstep(.10 + .16 * open, .03 + .1 * open, g) * in_;
    gill = slits * open;
    col = mix(col, vec3(.90, .40, .36), smoothstep(.42, .2, g) * in_ * .5);
    col = mix(col, vec3(.05, .01, .03), mouth * .9);
    col = mix(col, vec3(.62, .07, .09), slits);
  }
  float bands = sin(L.z * .013 + mottle * 6.) * .5 + .5;
  col = mix(col, col * vec3(.80, .66, .58), bands * .35 * (1. - belly));
  col *= mix(.80, .62, smoothstep(150., 1200., far)) + mix(.30, .55, smoothstep(150., 1200., far)) * h;
  if (fin) { col = mix(mix(col, vec3(.24, .07, .15), .7), vec3(.92, .33, .17), smoothstep(.05, .85, vKind.y)); col = mix(col, vec3(.10, .03, .11), veins * .7); }
  if (tendril) col = mix(vec3(.80, .55, .42), vec3(.95, .78, .62), vKind.y);
  if (frond) col = mix(vec3(.55, .08, .20), vec3(1., .42, .34), smoothstep(.0, .5, vKind.y) * .6 + barb * .5);
  if (garden) col = mix(vec3(.10, .10, .12), vKind.w > .5 ? vec3(.62, .10, .12) : vec3(.07, .30, .26), vKind.y);
  // Dark cousins in the deep share the shape and nothing else.
  col = mix(col, vec3(.035, .045, .06) * (.6 + h), uDark);

  // Asleep, she has the color of the clouds round her.
  col = mix(col, vec3(1.05, .93, .78) * (.72 + .5 * h), uPale);

  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float nl = dot(N, uKey);
  float wrap = clamp((nl + .22) / 1.22, 0., 1.);
  float thru = clamp(-nl, 0., 1.) * (fin ? .8 * (1. - veins * .6) : frond ? .7 : garden ? .16 : .05) + pow(clamp(dot(-V, uKey), 0., 1.), 4.) * (fin || frond ? .8 : .10);
  // Her own body shades the belly, and the aircraft leaves a shadow of its own.
  float shade = body ? mix(1., smoothstep(-.35, .25, dot(normalize(vN), uKey)), .8) : 1.;
  vec3 toCraft = uCraft - vWorld;
  float along = dot(toCraft, uKey);
  float miss = length(toCraft - uKey * along);
  float shadow = along > 0. ? 1. - .75 * smoothstep(9. + along * .012, 3., miss) * smoothstep(900., 200., along) : 1.;
  vec3 light = uKeyColor * wrap * shade * shadow * sunD * .235;
  light += uKeyColor * vec3(1., .46, .24) * thru * sunD * .20;
  // Light sinks into skin and comes out red along the edge of shadow.
  light += uKeyColor * vec3(1., .20, .16) * exp(-pow((nl - .02) * 4.2, 2.)) * sunD * (body ? .075 : .03) * (1. - uDark);
  float ao = garden ? .45 + .55 * vKind.y : mix(.55 + .6 * h, .78 + .26 * h, 1. - smoothstep(60., 500., far));
  light += (uAmbient * (.46 + .34 * N.y) + uHorizon * vec3(1., .8, .62) * .12 * (1. - N.y)) * skyD * ao;
  light += murk(vWorld.y) * 1.2;
  vec3 fl = uFlash.xyz - (vWorld - cameraPosition) ;
  vec3 c = col * light;
  float fres = pow(1. - clamp(dot(N, V), 0., 1.), 4.);
  c += (uHorizon * .34 * skyD + uKeyColor * .07 * wrap * sunD) * fres * (1. - uDark);
  vec3 half_ = normalize(V + uKey);
  float shine = clamp(dot(N, half_), 0., 1.);
  c += uKeyColor * (pow(shine, 24.) * .055 + pow(shine, 130.) * .16 * smoothstep(.35, .7, h) * smoothstep(1800., 300., far)) * sunD * shade * (garden ? .3 : 1.);
  // A sheen that changes color with the angle, like oil on water.
  if (body || fin) {
    float ndv = clamp(dot(N, V), 0., 1.);
    vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .33, .62) + ndv * 1.3 + mottle * .8 + drift * .6));
    c += film * vec3(.55, .8, 1.) * (uHorizon * skyD * .16 + uKeyColor * wrap * sunD * .035) * pow(1. - ndv, 1.6) * (1. - belly * .7) * (1. - uDark) * (1. - uPale);
  }

  // Living light: rows down the flank, brighter in the dark, running nose to tail when she sings.
  float need = clamp(1.15 - uDay * .85 + (1. - sunD) * .9, .25, 1.4);
  float wave = 0.;
  if (uSang >= 0. && uSang < 7.) {
    float front = -1700. + uSang * 760.;
    wave = exp(-pow((L.z - front) / 230., 2.)) + .6 * exp(-pow((L.z - front + 700.) / 230., 2.));
  }
  c += vec3(1.2, .22, .12) * gill * .28;
  float pulse = .72 + .28 * sin(uClock * .7 - L.z * .004);
  float glow = 0.;
  if (body) {
    float an = atan(L.y, abs(L.x));
    for (int k = 0; k < 3; k++) {
      float row = abs(an - (.32 - float(k) * .34) - .05 * sin(L.z * .006 + float(k)));
      vec2 cell = vec2(fract(L.z / (46. + float(k) * 17.)) - .5, row * 7.5);
      float size = .10 + .05 * sin(floor(L.z / (46. + float(k) * 17.)) * 7.7);
      glow += smoothstep(size, size * .25, length(cell)) * smoothstep(1400., 1150., abs(L.z));
    }
    // The landing ring on her back.
    float ring = length(vec2(L.x, L.z - ${padZ.toFixed(1)}));
    float dots = smoothstep(.55, .9, sin(atan(L.x, L.z - ${padZ.toFixed(1)}) * 14.));
    if (L.y > 0. && uDark < .5) glow += smoothstep(5., 1.5, abs(ring - 52.)) * dots * 2.4 * smoothstep(.3, .6, uCalm) * (.7 + .3 * sin(uClock * 2.2));
  } else if (fin) {
    glow += smoothstep(.93, 1., sin(vKind.y * 46. + L.z * .02)) * smoothstep(.2, 1., vKind.y) * .7 + smoothstep(.9, 1., vKind.y) * .4;
  } else if (frond) glow += (.10 + .5 * smoothstep(.6, 1., barb) + .8 * pow(max(0., sin(vKind.y * 22. - uClock * 1.1 + vKind.z)), 10.));
  else if (tendril) glow += pow(max(0., sin(vKind.y * 60. - uClock * .8 + vKind.z)), 8.) * .8 + .12;
  else glow += (vKind.w > .5 ? smoothstep(.6, .85, vKind.y) * .8 : smoothstep(.9, 1., vKind.y) * .12) * smoothstep(.55, 1.1, need);
  c += uGlowTint * glow * uGlow * need * (pulse + wave * 5.) * 1.5;
  c += uGlowTint * wave * .10 * uGlow * need;

  // Eyes, one each side.
  if (body && uDark < .5) {
    vec3 eye = vec3(${eyeSpot.x.toFixed(2)} * sign(L.x), ${eyeSpot.y.toFixed(2)}, ${eyeSpot.z.toFixed(2)});
    vec2 d = vec2(L.z - eye.z, L.y - eye.y) / ${eyeRadius.toFixed(1)};
    float rr = length(d);
    if (abs(L.x) > 30. && rr < 1.7) {
      float lid = smoothstep(1., .86, length(vec2(d.x, d.y / max(.02, uEye * .82))));
      // Folds of skin round the socket.
      c *= mix(1., .35, smoothstep(1.7, 1.02, rr)) * (.86 + .14 * sin(rr * 26. + sin(atan(d.y, d.x) * 3.) * .8));
      vec2 g = d - clamp(vec2(uLook.z, uLook.y) * .55, vec2(-.38), vec2(.38));
      float ir = length(g);
      vec3 iris = mix(vec3(1.5, .72, .16), vec3(.32, .10, .02), smoothstep(.22, .60, ir)) * (.75 + .45 * sin(atan(g.y, g.x) * 34. + ir * 9.));
      vec3 ball = mix(iris, vec3(.055, .035, .03), smoothstep(.56, .64, ir));
      ball = mix(vec3(.004), ball, smoothstep(.20, .25, length(g * vec2(1., .62))));
      vec3 e = ball * (light * 1.1 + .10 + .3 * uGlow * need);
      vec2 hl = d - vec2(-.24, .30);
      e += vec3(1.) * smoothstep(.13, .07, length(hl)) * (.35 + uDay) * sunD * .9;
      c = mix(c, e, lid);
    }
  }
  if (uShape > 0.) {
    // Only lightning shows it.
    c = vec3(.5, .6, .95) * uFlash.w * uShape * (.06 + fres * .9 + glow * .1);
  }
  outColor = vec4(c, 1.);
}
`

/** Drifters: bells of thin skin. Instanced, with a phase, a size and a glow each. */
export const drifterVertex = /* glsl */ `
in vec3 aLife;
out vec3 vL; out vec3 vWorld; out vec3 vN; out vec3 vLife;
uniform float uClock;
void main() {
  vec3 p = position; vL = p; vLife = aLife;
  // A stroke starts at the crown and runs down to the skirt: a quick squeeze, then a slow opening.
  float t = uClock * 1.5 + aLife.x, late = t - smoothstep(1., -.35, p.y) * 1.1;
  float squeeze = pow(.5 + .5 * sin(late), 2.2);
  float around = atan(position.z, position.x);
  if (p.y > -.37) {
    float low = smoothstep(.9, -.3, p.y);
    p.xz *= 1. + (.10 - squeeze * .26) * low + sin(around * 14. + uClock * 1.3) * .018 * low * low;
    p.y *= 1. + squeeze * .10 - .04;
  }
  else {
    float s = (-.35 - p.y);
    p.xz *= 1. - squeeze * .16;
    p.y += squeeze * .10 - s * .12 * squeeze;
    p.x += sin(uClock * 1.1 + aLife.x - s * 2.6 + position.z * 3.) * s * .22;
    p.z += s * .35 + cos(uClock * .9 + aLife.x * 2. - s * 2.2) * s * .16;
  }
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const drifterFragment = /* glsl */ `
precision highp float;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec3 vLife;
out vec4 outColor;
uniform float uClock;
${airGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  float az = atan(vL.z, vL.x), ndv = abs(dot(N, V)), bell = step(-.37, vL.y);
  float gore = pow(abs(sin(az * 7.)), 6.);
  // Each has a color of its own: rose, amber, or lilac.
  float who = fract(vLife.x * 3.7);
  vec3 warm = mix(vec3(.88, .34, .26), vec3(.92, .56, .22), smoothstep(.3, .5, who));
  warm = mix(warm, vec3(.50, .34, .80), smoothstep(.62, .8, who));
  vec3 col = mix(warm, warm * vec3(.55, .28, .42), smoothstep(.1, 1., vL.y) * .8 + gore * .3);
  // Branching canals inside the bell, and a pale frilled skirt.
  float canal = pow(1. - abs(sin(az * 7. + sin(vL.y * 9.) * .22)), 14.) * smoothstep(.96, .5, vL.y) * bell;
  col = mix(col, vec3(1., .82, .74), canal * .5 + smoothstep(-.12, -.3, vL.y) * bell * .5);
  // Through thin skin you see the dark cup of the stomach.
  float cup = smoothstep(.62, .92, ndv) * smoothstep(-.1, .35, vL.y) * bell;
  col = mix(col, warm * vec3(.60, .16, .22), cup * .5);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y), nl = dot(N, uKey);
  float back = pow(clamp(dot(-V, uKey), 0., 1.), 2.5);
  vec3 c = col * (uKeyColor * (clamp(nl * .7 + .3, 0., 1.) * .15 + back * .30) * sunD + uAmbient * (.36 + .26 * N.y) * skyD + murk(vWorld.y));
  float rim = pow(1. - ndv, 2.2);
  c += (uHorizon * skyD + uKeyColor * .12 * sunD) * rim * .5;
  vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .33, .62) + ndv * 1.6 + vL.y * .4 + who));
  c += film * (uHorizon * skyD * .22 + uKeyColor * sunD * .02) * pow(1. - ndv, 1.3) * bell;
  c += uKeyColor * pow(clamp(dot(N, normalize(V + uKey)), 0., 1.), 60.) * .10 * sunD * bell;
  float need = clamp(1.2 - uDay * .85 + (1. - sunD), .3, 1.5);
  float spots = smoothstep(.86, .97, sin(atan(vL.z, vL.x) * 14.) * sin(vL.y * 17.));
  float beat = .6 + .4 * sin(uClock * 1.5 + vLife.x);
  float run = pow(.5 + .5 * sin(uClock * 1.5 + vLife.x - smoothstep(1., -.35, vL.y) * 3. - 1.), 4.);
  c += vec3(.35, .95, .85) * (spots * (.7 + 1.2 * run) + canal * run * .8 + rim * .28 + (vL.y < -.4 ? .3 : 0.)) * vLife.z * need * beat;
  outColor = vec4(c, 1.);
}
`

export const hunterVertex = /* glsl */ `
in float aPhase;
out vec3 vL; out vec3 vWorld; out vec3 vN;
uniform float uClock;
void main() {
  vec3 p = position; vL = p;
  float s = abs(p.x) / 22.;
  // Stingray wings: the wave runs from nose to tail and grows toward the tips.
  p.y += sin(uClock * 5.5 + aPhase - s * 1.6 - p.z * .09) * s * s * 7.;
  p.y += sin(uClock * 5.5 + aPhase - p.z * .08) * smoothstep(5., 34., p.z) * 1.6;
  p.x += sin(uClock * 4. + aPhase + p.z * .06) * smoothstep(0., 34., p.z) * 2.;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const hunterFragment = /* glsl */ `
precision highp float;
in vec3 vL; in vec3 vWorld; in vec3 vN;
out vec4 outColor;
uniform float uClock;
${airGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  float ribs = pow(abs(sin(vL.z * .42 + abs(vL.x) * .25)), 8.);
  float stripe = smoothstep(.1, .5, sin(vL.z * .34 - abs(vL.x) * .55 + sin(vL.x * .4) * .6));
  vec3 col = mix(vec3(.10, .035, .05), vec3(.34, .08, .07), smoothstep(2., 22., abs(vL.x)));
  if (vL.y < 0.) col = mix(col, vec3(.62, .40, .30), .6);
  col = mix(col, vec3(.90, .38, .12), stripe * .6 * smoothstep(1., 7., abs(vL.x)));
  col = mix(col, vec3(.75, .52, .38), ribs * .25);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float back = pow(clamp(dot(-V, uKey), 0., 1.), 3.);
  vec3 c = col * (uKeyColor * (clamp(dot(N, uKey), 0., 1.) * .22 + back * .08) * sunD + uAmbient * .7 * skyD + murk(vWorld.y) * 1.1);
  c += murk(vWorld.y) * pow(1. - abs(dot(N, V)), 3.) * .6;
  float eyes = smoothstep(1.5, .6, length(vec2(abs(vL.x) - 2.6, vL.z + 24.))) * step(0., vL.y);
  c += vec3(1.8, .5, .12) * eyes * 2.;
  c += vec3(1.3, .28, .08) * smoothstep(.985, 1., sin(vL.z * .8 - uClock * 6.)) * smoothstep(3., 0., abs(abs(vL.x) - 6.)) * .8;
  outColor = vec4(c, 1.);
}
`
