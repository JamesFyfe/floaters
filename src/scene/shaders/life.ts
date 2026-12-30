import { airGLSL } from './common.ts'
import { eyeRadius, eyeSpot, padZ } from '../../game/giantShape.ts'

export const giantVertex = /* glsl */ `
in vec4 aKind;
out vec3 vLocal; out vec3 vWorld; out vec3 vN; out vec3 vObjN; out vec4 vKind;
uniform float uClock; uniform float uAlarm; uniform float uFurl; uniform float uSang;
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
    float side = sign(aKind.w), chord = abs(aKind.w) - 1.;
    p.y += sin(p.z * .017 - uClock * 2.1 + s * 3.) * s * (3. + 15. * s) * chord * (1. - uFurl);
    // The front edge leads each stroke and the back edge gives way behind it, more toward the tip.
    p.y -= cos(beat) * (chord - .3) * s * (90. + 120. * s) * (1. - uFurl);
    // On the way up the tip draws in and back.
    float up = max(0., cos(beat)) * s * s * (1. - uFurl);
    p.x -= side * up * 90.; p.z += up * 70.;
    n = normalize(n + vec3(-side * cos(beat) * s * .35, 0., cos(beat) * s * .25));
    swim = sin(uClock * .42 - (-1500. + aKind.z * 3000.) * .0021) * 40. * (.25 + 2.4 * aKind.z * aKind.z);
  } else if (aKind.x > 1.5 && aKind.x < 2.5) {
    float s = aKind.y * (1. - uFurl);
    // Asleep, they lie drawn up against the belly.
    float up = uFurl * step(.001, aKind.y);
    p.y = mix(p.y, max(p.y, -340. * (1. - u * .6)), up);
    p.x += sin(uClock * .31 + aKind.z - s * 3.4) * s * 120.;
    p.z += cos(uClock * .27 + aKind.z * 2. - s * 2.8) * s * 95.;
    if (aKind.w > .5) {
      // The ruff rises and falls in turn, and stands up when she sings or takes fright.
      float lift = .25 * sin(uClock * .55 - aKind.z * 1.4) + max(uAlarm, uSang >= 0. ? sin(min(uSang / 7., 1.) * 3.1416) : 0.);
      p.y += lift * s * 210. * (1. - .4 * s);
      p.z -= lift * s * s * 160.;
    }
  } else if (aKind.x > 2.5) {
    p.x += sin(uClock * .9 + aKind.z + p.z * .01) * aKind.y * aKind.y * 2.2;
  }
  if (aKind.x < .5) {
    // Breathing: the belly and flanks fill and empty.
    float breath = sin(uClock * .4189 - 1.2);
    p.xy *= 1. + .022 * breath * smoothstep(.45, -.3, n.y) * smoothstep(0., .2, u) * smoothstep(.85, .5, u);
    // Her throat fills when she sings, and trembles with the note.
    float song = uSang >= 0. ? smoothstep(0., .8, uSang) * smoothstep(7., 5., uSang) : 0.;
    p.xy *= 1. + song * (.085 + .012 * sin(uClock * 7. - p.z * .02)) * exp(-pow((u - .15) / .075, 2.)) * smoothstep(.2, -.5, n.y);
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
uniform float uClock; uniform float uGlow; uniform float uEye; uniform float uSang; uniform float uCalm; uniform float uDark; uniform float uShape; uniform float uOwn;
uniform mat3 uTurn; uniform float uPale; uniform vec3 uLook; uniform vec3 uCraft; uniform float uLantern; uniform float uStill; uniform vec3 uGlowTint; uniform float uScale;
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
  // Rows and pleats fade where they would all meet at the tip of her nose.
  float snout = smoothstep(-1494., -1400., L.z);
  bool frond = tendril && vKind.w > .5;
  float barb = frond ? vKind.w - 1. : 0.;
  // Fronds are feathers: bare gaps between the barbs.
  if (frond && barb > .16 && far < 5000. && sin(vKind.y * 330. - barb * 3.) < -.25 + smoothstep(5000., 1500., far) * .15 - .9 * smoothstep(1500., 5000., far)) discard;

  // Skin relief from noise at three sizes, so there is always something smaller to see.
  float h = bumpAt(L, far);
  float around = atan(vObjN.y, abs(vObjN.x) + 1e-4);
  float belly = smoothstep(.05, -.55, vObjN.y);
  float pleat = body ? sin(atan(L.y, abs(L.x)) * 46. + sin(L.z * .004) * 1.4) * belly * smoothstep(700., -900., L.z) * snout : 0.;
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
    slope += cross(On, vec3(0., 0., 1.)) * sign(L.x) * cos(s * 46. + sin(L.z * .004) * 1.4) * belly * (body ? smoothstep(700., -900., L.z) * snout : 0.) * .32;
    N = normalize(N - uTurn * slope);
  }
  h += pleat * .10 - veins * .06;

  vec3 back = vec3(.115, .090, .105), flank = vec3(.27, .155, .130), under = vec3(.90, .74, .57), dark = vec3(.040, .030, .038);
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
    col = mix(col, vec3(.84, .70, .52), spot * .62 * snout * smoothstep(-.05, .45, vObjN.y));
    // A soft lighter edge where dark back meets pale belly.
    col = mix(col, vec3(.80, .42, .28), exp(-pow((vObjN.y + .22) * 5.5, 2.)) * .55);
  }
  // Color drifts over her like cloud shadow, quicker when she sings.
  float drift = texture(uNoise, L / vec3(1100., 1100., 1700.) + vec3(0., uClock * .006, -uClock * .022)).r;
  float flush = smoothstep(.56, .78, drift) * (1. - uDark);
  if (body) col = mix(col, mix(vec3(.10, .17, .19), vec3(.33, .19, .16), smoothstep(-.1, .5, sin(uClock * .13 + L.z * .0011))), flush * .55 * (1. - belly * .7));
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
  if (fin) { col = mix(mix(col, vec3(.25, .11, .10), .7), vec3(.80, .44, .26), smoothstep(.05, .85, vKind.y)); col = mix(col, vec3(.16, .055, .05), veins * .7);
    // Dark along the front, blotched behind, and worn pale at the back edge.
    float chord = abs(vKind.w) - 1.;
    col = mix(col, vec3(.20, .10, .10), smoothstep(.22, .02, chord) * .6 + smoothstep(.48, .66, mottle) * .35);
    col = mix(col, vec3(.98, .74, .56), smoothstep(.86, 1., chord) * .5); }
  if (tendril) col = mix(vec3(.80, .55, .42), vec3(.95, .78, .62), vKind.y);
  if (frond) col = mix(vec3(.50, .14, .13), vec3(.92, .54, .38), smoothstep(.0, .5, vKind.y) * .6 + barb * .5);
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
  light += uKeyColor * vec3(1., .20, .16) * exp(-pow((nl - .02) * 4.2, 2.)) * sunD * (body ? .032 : .02) * (1. - uDark);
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
    c += mix(vec3(dot(film, vec3(.33))), film, .6) * vec3(.9, .85, .8) * (uHorizon * skyD * .16 + uKeyColor * wrap * sunD * .035) * pow(1. - ndv, 1.6) * (1. - belly * .7) * (1. - uDark) * (1. - uPale);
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
  // The flank lights spread into the skin as she fills, even in full sun.
  float full = uGlow * (1. - uDark);
  c += vec3(1., .43, .075) * uLantern * 85. / (35. + dot(toCraft, toCraft));
  c += uGlowTint * full * full * (.08 + .32 * fres + (fin ? .5 * veins : 0.));
  if (body) {
    float an = atan(L.y, abs(L.x));
    for (int k = 0; k < 3; k++) {
      float row = abs(an - (.32 - float(k) * .34) - .05 * sin(L.z * .006 + float(k)));
      vec2 cell = vec2(fract(L.z / (46. + float(k) * 17.)) - .5, row * 7.5);
      float size = .10 + .05 * sin(floor(L.z / (46. + float(k) * 17.)) * 7.7);
      size += .13 * full;
      c += uGlowTint * full * (.65 + full) * (1. - smoothstep(.01, .13, row)) * pulse * snout;
      glow += smoothstep(size, size * .25, length(cell)) * smoothstep(1400., 1150., abs(L.z));
    }
    // The landing ring on her back.
    float ring = length(vec2(L.x, L.z - ${padZ.toFixed(1)}));
    float dots = smoothstep(.55, .9, sin(atan(L.x, L.z - ${padZ.toFixed(1)}) * 14.));
    if (L.y > 0. && uDark < .5) c += uGlowTint * (1. + uGlow) * smoothstep(5., 1.5, abs(ring - 52.)) * dots * 2.4 * smoothstep(.3, .6, uCalm) * (.7 + .3 * sin(uClock * 2.2));
  } else if (fin) {
    glow += smoothstep(.93, 1., sin(vKind.y * 46. + L.z * .02)) * smoothstep(.2, 1., vKind.y) * .7 + smoothstep(.9, 1., vKind.y) * .4;
  } else if (frond) glow += (.10 + .5 * smoothstep(.6, 1., barb) + .8 * pow(max(0., sin(vKind.y * 22. - uClock * 1.1 + vKind.z)), 10.));
  else if (tendril) glow += pow(max(0., sin(vKind.y * 60. - uClock * .8 + vKind.z)), 8.) * .8 + .12;
  else glow += (vKind.w > .5 ? smoothstep(.6, .85, vKind.y) * .8 : smoothstep(.9, 1., vKind.y) * .12) * smoothstep(.55, 1.1, need);
  c += uGlowTint * glow * uGlow * max(need, 1.25 - uDark) * (pulse + wave * 5.) * 1.5;
  c += uGlowTint * wave * .10 * uGlow * need;

  // The first slow beat beneath the folded fins.
  if (uStill > 0.) {
    float heart = exp(-dot(L, L) / 270000.);
    c += uGlowTint * uGlow * (.04 + .48 * fres + heart * (.36 + 1.25 * h));
  }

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
    c = vec3(.5, .6, .95) * (uFlash.w + uOwn) * uShape * (.06 + fres * .9 + glow * .1);
  }
  outColor = vec4(c, 1.);
}
`

/** Drifters: bells of thin skin. Instanced, with a phase, a size, a glow and the way the air drags at each. */
export const drifterVertex = /* glsl */ `
in vec3 aLife; in vec3 aDrag; in vec4 aKind;
out vec3 vL; out vec3 vWorld; out vec3 vN; out vec3 vLife; out vec4 vKind; out float vStroke;
uniform float uClock;
float grip(float t) { return pow(.5 + .5 * sin(t), 2.2); }
void main() {
  vec3 p = position; vL = p; vLife = aLife; vKind = aKind;
  // A stroke starts at the crown and runs down to the skirt: a quick squeeze, then a slow opening.
  float t = uClock * 1.5 + aLife.x;
  t += .35 * cos(t);
  float rim = t - 1.1, s = aKind.y, around = atan(position.z, position.x);
  float hem = 1.12 - .32 * grip(rim);
  vStroke = grip(aKind.x < .5 ? t - smoothstep(1., -.35, p.y) * 1.1 : rim - s * 2.6);
  if (aKind.x < .5) {
    float low = smoothstep(.9, -.3, p.y);
    p.xz *= mix(1., hem, low * low * (3. - 2. * low)) - .05 * vStroke * (1. - low);
    // The skirt is thrown out late, like the edge of a cloth, and shivers.
    p.xz *= 1. + low * low * low * (.05 * sin(rim - 1.3) + .014 * sin(around * 8. + uClock * 2.2));
    p.y += vStroke * .09 * (1. - low) - low * low * .07 * cos(rim - .5);
  } else {
    float len = aKind.x < 1.5 ? aKind.w : 1.4, root = aKind.x < 1.5 ? -.13 : -.10;
    // Each squeeze is passed down the length, then the air has its way with the rest.
    float follow = aKind.x < 1.5 ? hem * mix(1., .80 - .30 * vStroke, smoothstep(0., .7, s)) : 1. - .12 * grip(rim) + .35 * s * vStroke;
    p.xz *= follow;
    p.y = root + (p.y - root) * (1.05 - .20 * grip(rim - s * 1.4)) - (aKind.x < 1.5 ? .07 * cos(rim - .5) : 0.);
    float sway = s * len * (aKind.x < 1.5 ? .13 : .09);
    p.x += (sin(uClock * .9 + aKind.z * .4 + aLife.x - s * 4.2) + .4 * sin(uClock * 1.9 + aKind.z - s * 9.)) * sway;
    p.z += (cos(uClock * .8 + aKind.z * .5 + aLife.x * 2. - s * 3.8) + .4 * cos(uClock * 1.7 + aKind.z - s * 8.)) * sway;
    p -= aDrag * s * s * len * 1.1;
  }
  p.y += (grip(rim + .3) - .4) * .10;
  vec4 w = modelMatrix * instanceMatrix * vec4(p, 1.);
  vWorld = w.xyz;
  vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`
export const drifterFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec3 vL; in vec3 vWorld; in vec3 vN; in vec3 vLife; in vec4 vKind; in float vStroke;
out vec4 outColor;
uniform float uClock; uniform sampler3D uNoise;
${airGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  bool isBell = vKind.x < .5, arm = vKind.x > 1.5;
  float az = atan(vL.z, vL.x), ndv = abs(dot(N, V)), bell = isBell ? 1. : 0., under = isBell ? step(.62, vKind.y) : 0., outer = bell - under;
  // Each has a color of its own: rose, amber, or lilac.
  float who = fract(vLife.x * 3.7);
  vec3 warm = mix(vec3(.80, .36, .31), vec3(.84, .52, .24), smoothstep(.3, .5, who));
  warm = mix(warm, vec3(.52, .36, .54), smoothstep(.62, .8, who));
  vec3 deep = warm * vec3(.60, .17, .24);
  float n1 = texture(uNoise, vL * .9 + vLife.x).r, n2 = texture(uNoise, vL * 3.7 + vLife.x).g;
  vec3 col = warm; float canal = 0., lamps = 0., organ = 0.;
  if (isBell) {
    float low = smoothstep(.95, -.3, vL.y), r = length(vL.xz);
    // Canals run down from the crown and fork on their way to the skirt.
    float wander = (n1 - .5) * 1.5 + (n2 - .5) * .12;
    float trunk = pow(1. - abs(sin(az * 8. + wander)), mix(22., 10., low));
    float fork = pow(1. - abs(sin(az * 24. + wander * 3. + sin(vL.y * 11.))), 12.) * smoothstep(.35, .0, vL.y);
    canal = max(trunk * smoothstep(1., .85, vL.y), fork * .6) * outer;
    // Four loops in the crown, seen through the skin.
    float q = mod(az + .785, 1.5708) - .785;
    vec2 at = vec2(cos(q), sin(q)) * r - vec2(.36, 0.);
    organ = smoothstep(.075, .03, abs(length(at * vec2(1., .85)) - .15 + (n2 - .5) * .05)) * smoothstep(.13, .02, at.x) * step(.3, vL.y) * outer;
    // Freckles, thick on the crown and thin at the skirt.
    float freckle = smoothstep(.56, .70, n2) * (1. - low * .7);
    col = mix(warm, deep, smoothstep(.1, 1., vL.y) * .45 + smoothstep(.40, .70, n1) * .30);
    col = mix(col, deep * .8, freckle * .5);
    col = mix(col, vec3(1., .80, .70), canal * .42);
    col = mix(col, vec3(1., .74, .52), organ * .8);
    float hem = smoothstep(-.14, -.30, vL.y) * smoothstep(.45, .7, r);
    col = mix(col, vec3(1., .84, .74), hem * .6);
    // One light on every scallop.
    lamps = smoothstep(.30, .10, length(vec2(sin(az * 8.) * .9, (vL.y + .24) * 7.))) * outer;
    col = mix(col, deep * .55, under * smoothstep(.75, .1, r) * .8);
  } else if (arm) col = mix(warm * vec3(.95, .55, .55), vec3(1., .85, .76), pow(abs(vKind.w), 3.) * .8);
  else col = mix(warm, vec3(1., .86, .78), .35 + .3 * vKind.y);
  float sunD = sunDepth(vWorld.y), skyD = skyDepth(vWorld.y), nl = dot(N, uKey);
  float back = pow(clamp(dot(-V, uKey), 0., 1.), 2.5), thin = isBell ? .35 + .65 * (1. - ndv) : .8;
  vec3 c = col * (uKeyColor * (clamp(nl * .75 + .25, 0., 1.) * .15 + back * .28 * thin) * sunD + uAmbient * (.36 + .26 * N.y) * skyD + murk(vWorld.y));
  // Light gathers in the wall of the bell, where there is most of it to pass through.
  c += warm * vec3(1., .62, .5) * uKeyColor * sunD * (.035 + .05 * vStroke) * pow(1. - ndv, 1.5) * bell;
  float rim = pow(1. - ndv, 2.2);
  c += (uHorizon * skyD + uKeyColor * .12 * sunD) * rim * (isBell ? .42 : .15);
  vec3 film = .5 + .5 * cos(6.283 * (vec3(0., .33, .62) + ndv * 1.6 + vL.y * .4 + who));
  c += film * (uHorizon * skyD * .16 + uKeyColor * sunD * .015) * pow(1. - ndv, 1.3) * outer;
  float shine = clamp(dot(N, normalize(V + uKey)), 0., 1.);
  c += uKeyColor * (pow(shine, 50.) * .06 + pow(shine, 400.) * .5) * sunD * outer;
  c *= 1. - .35 * under;
  float need = clamp(1.2 - uDay * .85 + (1. - sunD), .3, 1.5);
  // Its light runs down with the stroke, crown to skirt to the ends of the tentacles.
  float beads = isBell ? 0. : arm ? pow(abs(vKind.w), 6.) * .35 : pow(max(0., sin(vKind.y * 48.)), 8.) * 1.1 + .12;
  float glow = lamps * (1. + 1.4 * vStroke) + canal * (.12 + .8 * vStroke) + organ * (.35 + .5 * vStroke) + rim * .25 * outer + beads * (.35 + 1.5 * vStroke);
  c += mix(vec3(.35, .95, .85), vec3(1., .62, .40), organ * .6) * glow * vLife.z * need * .85;
  outColor = vec4(c, 1.);
}
`
