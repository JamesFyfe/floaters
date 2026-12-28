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
  float swim = sin(uClock * .42 - p.z * .0021) * 24. * (.25 + 2.4 * u * u);
  if (aKind.x > .5 && aKind.x < 1.5) {
    float s = aKind.y;
    // Asleep, the fins are wrapped in against the body.
    p.x = mix(p.x, sign(p.x) * min(abs(p.x), 420. - 120. * abs(aKind.z - .4)), uFurl * .92);
    float beat = uClock * (.36 + uAlarm * .3) - s * 2.3 - aKind.z * 5.;
    p.y += sin(beat) * s * s * 330. + sin(beat * .5) * s * 26.;
    n = normalize(n + vec3(-aKind.w * cos(beat) * s * .35, 0., 0.));
    swim = sin(uClock * .42 - (-1500. + aKind.z * 3000.) * .0021) * 24. * (.25 + 2.4 * aKind.z * aKind.z);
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
  float a = texture(uNoise, p / 900.).r;
  float b = texture(uNoise, p / 170. + .3).g;
  float c = texture(uNoise, p / 31. + .7).g * (1. - smoothstep(500., 2200., far));
  return a * .8 + b * .42 + c * .22;
}

void main() {
  vec3 V = normalize(cameraPosition - vWorld);
  float far = distance(cameraPosition, vWorld);
  vec3 N = normalize(vN);
  vec3 L = vLocal;
  float kind = vKind.x;
  bool body = kind < .5, fin = kind > .5 && kind < 1.5, tendril = kind > 1.5 && kind < 2.5, garden = kind > 2.5;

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
    float strength = mix(5.5, 30., smoothstep(200., 3000., far));
    vec3 slope = (t1 * gx + t2 * gy) * strength;
    float s = atan(L.y, abs(L.x));
    slope += cross(On, vec3(0., 0., 1.)) * sign(L.x) * cos(s * 46. + sin(L.z * .004) * 1.4) * belly * (body ? smoothstep(700., -900., L.z) : 0.) * .32;
    N = normalize(N - uTurn * slope);
  }
  h += pleat * .10 - veins * .06;

  vec3 back = vec3(.105, .085, .215), flank = vec3(.25, .075, .17), under = vec3(.92, .70, .60), dark = vec3(.030, .028, .085);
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
  float bands = sin(L.z * .013 + mottle * 6.) * .5 + .5;
  col = mix(col, col * vec3(.80, .66, .58), bands * .35 * (1. - belly));
  col *= mix(.80, .62, smoothstep(150., 1200., far)) + mix(.30, .55, smoothstep(150., 1200., far)) * h;
  if (fin) { col = mix(mix(col, vec3(.24, .07, .15), .7), vec3(.92, .33, .17), smoothstep(.05, .85, vKind.y)); col = mix(col, vec3(.10, .03, .11), veins * .7); }
  if (tendril) col = mix(vec3(.80, .55, .42), vec3(.95, .78, .62), vKind.y);
  if (garden) col = mix(vec3(.10, .10, .12), vKind.w > .5 ? vec3(.62, .10, .12) : vec3(.07, .30, .26), vKind.y);
  // Dark cousins in the deep share the shape and nothing else.
  col = mix(col, vec3(.035, .045, .06) * (.6 + h), uDark);

  // Asleep, she has the color of the clouds round her.
  col = mix(col, vec3(1.05, .93, .78) * (.72 + .5 * h), uPale);

  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float nl = dot(N, uKey);
  float wrap = clamp((nl + .22) / 1.22, 0., 1.);
  float thru = clamp(-nl, 0., 1.) * (fin ? .8 * (1. - veins * .6) : garden ? .16 : .05) + pow(clamp(dot(-V, uKey), 0., 1.), 4.) * (fin ? .8 : .10);
  // Her own body shades the belly, and the aircraft leaves a shadow of its own.
  float shade = body ? mix(1., smoothstep(-.35, .25, dot(normalize(vN), uKey)), .8) : 1.;
  vec3 toCraft = uCraft - vWorld;
  float along = dot(toCraft, uKey);
  float miss = length(toCraft - uKey * along);
  float shadow = along > 0. ? 1. - .75 * smoothstep(9. + along * .012, 3., miss) * smoothstep(900., 200., along) : 1.;
  vec3 light = uKeyColor * wrap * shade * shadow * sunD * .235;
  light += uKeyColor * vec3(1., .46, .24) * thru * sunD * .20;
  float ao = garden ? .45 + .55 * vKind.y : .55 + .6 * h;
  light += (uAmbient * (.46 + .34 * N.y) + uHorizon * vec3(1., .8, .62) * .12 * (1. - N.y)) * skyD * ao;
  light += murk(vWorld.y) * 1.2;
  vec3 fl = uFlash.xyz - (vWorld - cameraPosition) ;
  vec3 c = col * light;
  float fres = pow(1. - clamp(dot(N, V), 0., 1.), 4.);
  c += (uHorizon * .34 * skyD + uKeyColor * .07 * wrap * sunD) * fres * (1. - uDark);
  vec3 half_ = normalize(V + uKey);
  c += uKeyColor * pow(clamp(dot(N, half_), 0., 1.), 34.) * .06 * sunD * shade;

  // Living light: rows down the flank, brighter in the dark, running nose to tail when she sings.
  float need = clamp(1.15 - uDay * .85 + (1. - sunD) * .9, .25, 1.4);
  float wave = 0.;
  if (uSang >= 0. && uSang < 7.) {
    float front = -1700. + uSang * 760.;
    wave = exp(-pow((L.z - front) / 230., 2.)) + .6 * exp(-pow((L.z - front + 700.) / 230., 2.));
  }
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
  } else if (tendril) glow += pow(max(0., sin(vKind.y * 60. - uClock * .8 + vKind.z)), 8.) * .8 + .12;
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
      c *= mix(1., .35, smoothstep(1.7, 1.02, rr));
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
  float beat = sin(uClock * 1.5 + aLife.x);
  if (p.y > -.35) { p.xz *= 1. + beat * .07 * smoothstep(1., -.35, p.y); p.y *= 1. - beat * .06; }
  else {
    float s = (-.35 - p.y);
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
  float gore = pow(abs(sin(atan(vL.z, vL.x) * 7.)), 6.);
  vec3 col = mix(vec3(.80, .40, .28), vec3(.58, .12, .14), smoothstep(.1, 1., vL.y) * .7 + gore * .25);
  col = mix(col, vec3(.70, .62, .86), fract(vLife.x * 3.7) * .5);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y), nl = dot(N, uKey);
  float back = pow(clamp(dot(-V, uKey), 0., 1.), 2.5);
  vec3 c = col * (uKeyColor * (clamp(nl * .7 + .3, 0., 1.) * .15 + back * .30) * sunD + uAmbient * (.36 + .26 * N.y) * skyD + murk(vWorld.y));
  float rim = pow(1. - abs(dot(N, V)), 2.2);
  c += (uHorizon * skyD + uKeyColor * .12 * sunD) * rim * .5;
  float need = clamp(1.2 - uDay * .85 + (1. - sunD), .3, 1.5);
  float spots = smoothstep(.86, .97, sin(atan(vL.z, vL.x) * 14.) * sin(vL.y * 17.));
  float beat = .6 + .4 * sin(uClock * 1.5 + vLife.x);
  c += vec3(.35, .95, .85) * (spots * 1.3 + rim * .28 + (vL.y < -.4 ? .3 : 0.)) * vLife.z * need * beat;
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
  p.y += sin(uClock * 5.5 + aPhase - s * 2. - p.z * .03) * s * s * 5.5;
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
  vec3 col = mix(vec3(.17, .07, .06), vec3(.52, .18, .10), smoothstep(2., 22., abs(vL.x)));
  col = mix(col, vec3(.75, .52, .38), ribs * .35);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y);
  float back = pow(clamp(dot(-V, uKey), 0., 1.), 3.);
  vec3 c = col * (uKeyColor * (clamp(dot(N, uKey), 0., 1.) * .3 + back * .4) * sunD + uAmbient * skyD + murk(vWorld.y) * 1.6);
  c += murk(vWorld.y) * pow(1. - abs(dot(N, V)), 3.) * 2.;
  float eyes = smoothstep(1.5, .6, length(vec2(abs(vL.x) - 2.6, vL.z + 24.))) * step(0., vL.y);
  c += vec3(1.8, .5, .12) * eyes * 2.;
  c += vec3(1.3, .28, .08) * smoothstep(.985, 1., sin(vL.z * .8 - uClock * 6.)) * smoothstep(3., 0., abs(abs(vL.x) - 6.)) * .8;
  outColor = vec4(c, 1.);
}
`
