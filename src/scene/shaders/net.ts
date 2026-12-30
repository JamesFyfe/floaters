import { mostHoles } from '../../game/life/nets.ts'
import { afterGLSL, airGLSL } from './common.ts'

export const pathPoints = 24
const spokes = 18, reach = 1.75

/** The net's own shape, shared by the strands and those who climb on them. */
const shape = /* glsl */ `
uniform float uClock; uniform float uR; uniform float uFurl; uniform float uSeed;
vec3 sway(vec2 p) {
  float r = length(p) / uR, belly = max(0., 1. - r * r / ${(reach * reach).toFixed(2)});
  float z = (sin(uClock * .5 + uSeed) * .10 + .08) * uR * belly + sin(p.x * .03 + p.y * .02 - uClock * 1.3) * 2.2 * belly;
  // Drawn in before a storm: gathered to a rope, hand over hand from both sides.
  float k = smoothstep(0., 1., uFurl);
  return vec3(p.x * mix(1., .035, k), p.y * mix(1., .9, k), z * (1. - k));
}
`
export const netVertex = /* glsl */ `
out vec2 vP; out vec3 vWorld; out float vDepth;
${shape}
void main() {
  vP = position.xy * uR * ${reach.toFixed(2)};
  vec4 w = modelMatrix * vec4(sway(vP), 1.), e = viewMatrix * w;
  vWorld = w.xyz; vDepth = -e.z;
  gl_Position = projectionMatrix * e;
}
`
export const netFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vP; in vec3 vWorld; in float vDepth;
out vec4 outColor;
uniform float uClock; uniform float uR; uniform float uFurl; uniform float uSeed;
uniform vec3 uHoles[${mostHoles}]; uniform vec2 uPath[${pathPoints}]; uniform float uWoven;
${airGLSL}
${afterGLSL}
float h11(float n) { return fract(sin(n * 91.7 + uSeed * 7.) * 4375.5); }
/** A strand of a given half-thickness at a distance d from its middle, never thinner than the screen can show. */
float strand(float d, float wide, float px) {
  float w = max(wide, px * .75);
  return smoothstep(w + px * .6, w - px * .4, d) * min(1., wide / w * 1.5) + exp(-d / (wide * 7. + px)) * .22;
}
void main() {
  float r = length(vP), a = atan(vP.y, vP.x), px = max(length(dFdx(vP)), length(dFdy(vP)));
  if (uFurl > .5) px = min(px, 9.);
  // Spokes, each a little out of true. Every third runs on to the canyon wall.
  float k = a / 6.28318 * ${spokes.toFixed(1)}, id = floor(k), at = k - id;
  float lean0 = (h11(mod(id, ${spokes.toFixed(1)})) - .5) * .5, lean1 = (h11(mod(id + 1., ${spokes.toFixed(1)})) - .5) * .5;
  float d0 = abs(at - lean0), d1 = abs(1. + lean1 - at);
  float near = d0 < d1 ? mod(id, ${spokes.toFixed(1)}) : mod(id + 1., ${spokes.toFixed(1)}), wedge = min(d0, d1) * 6.28318 / ${spokes.toFixed(1)} * r;
  float rope = step(.5, mod(near, 3.)) > .5 ? 0. : 1.;
  float inside = smoothstep(uR * 1.02, uR * .99, r);
  float line = strand(wedge, .55 + .8 * rope, px) * max(inside, rope * smoothstep(uR * ${reach.toFixed(2)}, uR * 1.4, r));
  // The spiral sags between the spokes like any web.
  float t = clamp((at - lean0) / (1. + lean1 - lean0), 0., 1.), sag = 1. + .10 * sin(t * 3.14159);
  float gap = mix(11., 17., r / uR), turn = r * sag / gap + a / 6.28318, ring = abs(fract(turn) - .5) * gap;
  float fade = smoothstep(gap * .55, gap * .2, px);
  float web = strand(gap * .5 - ring, .32, px) * inside * smoothstep(6., 14., r);
  web = mix(.10 * inside, web, fade);
  float edge = strand(abs(r * sag - uR), 1.1, px);
  // Gaps and tears.
  float open = 1., hem = 0., clear = 1e4;
  for (int i = 0; i < ${mostHoles}; i++) {
    vec3 h = uHoles[i];
    if (h.z < 1.) continue;
    float jag = i < 3 ? 0. : sin(atan(vP.y - h.y, vP.x - h.x) * 7. + float(i)) * h.z * .16;
    float d = length(vP - h.xy) - h.z - jag;
    open *= smoothstep(-px, px, d); clear = min(clear, d);
    if (i < 3) hem += strand(abs(d), .8, px);
  }
  float strong = .25 + .75 * smoothstep(0., uR * .42, clear);
  // The path you flew, in gold.
  float gold = 0.;
  if (uWoven > .01) {
    float d = 1e4;
    for (int i = 0; i < ${pathPoints - 1}; i++) {
      if (float(i) / ${(pathPoints - 1).toFixed(1)} > uWoven) break;
      vec2 p0 = uPath[i] * uR * .8, p1 = uPath[i + 1] * uR * .8, e = p1 - p0;
      d = min(d, length(vP - p0 - e * clamp(dot(vP - p0, e) / max(dot(e, e), 1e-3), 0., 1.)));
    }
    gold = strand(d, 1.6, px) * 1.4;
  }
  float all = (max(line, web) + edge * .8) * open + hem * .55;
  // Light runs along the strands, out from the middle, and dew hangs where they cross.
  float run = pow(.5 + .5 * sin(r * .045 - uClock * 1.6 + near * 1.3), 8.);
  vec3 teal = vec3(.10, .78, .62), pale = vec3(.42, .86, .74);
  vec3 c = mix(teal, pale, web * .4) * (.30 + 1.2 * run) * strong + teal * hem * .25;
  c += murk(vWorld.y) * 2. + uAmbient * .25 * skyDepth(vWorld.y);
  float alpha = clamp(all, 0., 1.);
  c = mix(c, vec3(1.7, 1.05, .35) * (1. + run), clamp(gold, 0., 1.));
  alpha = max(alpha, clamp(gold, 0., 1.));
  if (uFurl > .02) alpha = mix(alpha, inside * .75, uFurl * .8);
  if (alpha < .004) discard;
  float dist = distance(cameraPosition, vWorld);
  vec3 V = (vWorld - cameraPosition) / dist;
  alpha *= exp(-dist / 5200.) * seen(gl_FragCoord.xy / uFrame, dist, vDepth) * smoothstep(8900., 7000., dist);
  outColor = vec4(print(c) * alpha, alpha * .85);
}
`

/** The Weavers themselves: along a spoke for a while, then round to the next. */
export const climberVertex = /* glsl */ `
in vec4 aKind; in vec4 aWho;
out vec3 vN; out vec3 vWorld; out vec3 vL; out float vDepth; out vec2 vLeg;
uniform vec3 uHoles[${mostHoles}];
${shape}
vec2 spot(float t) {
  float leg = t * (.05 + .05 * aWho.z) + aWho.x * 40., n = floor(leg), f = fract(leg);
  float a0 = fract(sin((n + aWho.y * 91.) * 12.9) * 4375.), a1 = fract(sin((n + 1. + aWho.y * 91.) * 12.9) * 4375.);
  float home = floor(aWho.w * ${spokes.toFixed(1)}) / ${spokes.toFixed(1)} * 6.28318;
  float r = mix(.12 + .85 * a0, .12 + .85 * a1, smoothstep(.1, .9, f)) * uR;
  vec2 p = vec2(cos(home), sin(home)) * r;
  // Some of them are always at the newest tear.
  int i = 3 + int(aWho.y * 5.);
  vec3 h = uHoles[i];
  if (h.z > 1. && aWho.x < .8) { float b = t * .25 * (aWho.z - .5) * 4. + aWho.w * 6.28; p = h.xy + vec2(cos(b), sin(b)) * (h.z + 3.); }
  return p;
}
void main() {
  vec2 p = spot(uClock), q = spot(uClock + .4);
  // Walks the way it is going, and hangs head up when it stops.
  float going = length(q - p) / .4, walk = smoothstep(.3, 2.5, going);
  vec2 f = normalize(mix(vec2(0., 1.), (q - p) / max(going * .4, 1e-3), walk) + vec2(1e-3, 0.));
  float size = 5. + 5. * aWho.z;
  vec3 o = position; vL = o; vLeg = aKind.xy;
  if (aKind.x > .5 && aKind.x < 1.5) {
    // Four feet hold while four step: back slowly on the strand, then lifted and set down ahead.
    float pair = floor(aKind.z * .5), k = fract(uClock * (.7 + .16 * going) + mod(pair + step(0., aKind.w), 2.) * .5 + pair * .06 + aWho.x);
    float ahead = k < .62 ? mix(1., -1., k / .62) : mix(-1., 1., smoothstep(.62, 1., k));
    float lift = k > .62 ? sin((k - .62) / .38 * 3.1416) : 0.;
    o.y += ahead * .13 * aKind.y * walk;
    o.z += lift * .16 * sin(aKind.y * 2.2) * walk;
    // Standing still, the front pair draws silk and pulls it tight.
    float work = (1. - walk) * step(pair, .5) * aKind.y;
    o.xy += vec2(-aKind.w * (.16 + .12 * sin(uClock * 3.4 + aKind.w)), -.10 + .12 * cos(uClock * 3.4 + aKind.w)) * work;
    o.z += (.12 + .08 * sin(uClock * 6.8)) * work;
  } else {
    // The body rides on its legs, and the lantern swings behind.
    o.z += sin(uClock * (.7 + .16 * going) * 12.566) * .012 * walk + sin(uClock * 1.1 + aWho.x * 9.) * .012;
    if (o.y < -.02) { float hang = -.02 - o.y; o.x += sin(uClock * 1.9 + aWho.x * 20.) * .16 * hang; o.xz *= 1. + .05 * sin(uClock * 2.2 + aWho.w * 9.) * smoothstep(0., .2, hang); }
  }
  o *= size;
  vec3 local = sway(p) + vec3(f.y * o.x + f.x * o.y, -f.x * o.x + f.y * o.y, o.z);
  vec4 w = modelMatrix * vec4(local, 1.), e = viewMatrix * w;
  vN = mat3(modelMatrix) * vec3(f.y * normal.x + f.x * normal.y, -f.x * normal.x + f.y * normal.y, normal.z);
  vWorld = w.xyz; vDepth = -e.z;
  gl_Position = projectionMatrix * e;
}
`
export const climberFragment = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vN; in vec3 vWorld; in vec3 vL; in float vDepth; in vec2 vLeg;
out vec4 outColor;
uniform float uClock;
${airGLSL}
${afterGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  float dist = distance(cameraPosition, vWorld), rim = pow(1. - abs(dot(N, V)), 2.);
  bool leg = vLeg.x > .5 && vLeg.x < 1.5, eye = vLeg.x > 1.5;
  vec3 col = mix(vec3(.26, .11, .08), vec3(.50, .27, .16), smoothstep(-.1, .2, vL.y));
  // Banded legs with pale feet.
  if (leg) col = mix(mix(vec3(.17, .07, .06), vec3(.66, .38, .22), smoothstep(-.2, .3, sin(vLeg.y * 26.))), vec3(.80, .66, .48), smoothstep(.88, 1., vLeg.y));
  float nl = dot(N, uKey), sky = skyDepth(vWorld.y);
  vec3 c = col * (uAmbient * (.7 + .3 * N.y) * sky + murk(vWorld.y) * (2.4 + N.y) + uKeyColor * max(0., nl) * .16 * sunDepth(vWorld.y));
  c += vec3(.25, .9, .7) * rim * (leg ? .14 : .26);
  // A lantern in the belly, seen between dark ribs, and its light on the legs.
  float beat = .7 + .3 * sin(uClock * 2. + vWorld.x * .01);
  float belly = smoothstep(-.04, -.22, vL.y);
  if (!leg && !eye) {
    float ribs = smoothstep(.15, .75, abs(sin(vL.y * 26. + abs(vL.x) * 5.)));
    c += vec3(.35, 1.2, .9) * belly * beat * (.10 + .95 * ribs * (.35 + .65 * abs(dot(N, V))));
  } else if (leg) c += vec3(.20, .75, .55) * beat * .22 * smoothstep(.7, .0, vLeg.y) * smoothstep(.15, -.35, vL.y);
  else c = vec3(.01) + vec3(.55, 1.5, 1.1) * (.25 + pow(max(0., dot(N, V)), 3.)) * .7;
  float a = exp(-dist / 5200.) * seen(gl_FragCoord.xy / uFrame, dist, vDepth);
  outColor = vec4(print(c) * a, a);
}
`
