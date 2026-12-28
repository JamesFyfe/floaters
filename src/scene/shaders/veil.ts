import { afterGLSL, airGLSL } from './common.ts'

export const veilVertex = /* glsl */ `
out vec2 vAt; out vec3 vWorld; out vec3 vN; out vec2 vPlace; out float vDepth;
uniform float uClock; uniform float uLong; uniform float uTall; uniform float uFurl; uniform float uPhase; uniform vec3 uYou;
vec3 hang(vec2 at) {
  float u = at.x, v = at.y, t = uClock;
  vec3 p = vec3((u - .5) * uLong, (.5 - v) * uTall, 0.);
  // The top edge sags between the places that hold her up, and the hem trails unevenly.
  p.y += sin(u * 9. + uPhase + t * .13) * uTall * .07 - v * uTall * (.10 * sin(u * 17. + uPhase * 2. + t * .11) + .07 * sin(u * 41. - t * .17));
  // Long slow folds, smaller ones, and a flutter at the hem.
  p.z += sin(u * 7. + t * .21 + uPhase) * .050 * uLong * (.45 + .55 * v);
  p.z += sin(u * 24. - t * .43 + v * 1.4) * .012 * uLong * (.2 + v);
  p.z += sin(u * 71. + t * 1.1 - v * 3.) * 5. * v * v;
  // She gives way round the aircraft and falls closed behind it.
  vec3 d = p - uYou;
  p.z += (d.z >= 0. ? 1. : -1.) * 95. * exp(-dot(d.xy, d.xy) / 26000.) * exp(-d.z * d.z / 24000.);
  // Rolled up, tight as a scroll.
  float k = smoothstep(.0, 1., clamp(uFurl * 1.5 - .5 * abs(u - .5) * 2., 0., 1.));
  float a = v * 24. + u * 2., r = uTall * .055 * (1. - v * .6);
  vec3 roll = vec3(p.x * .94, sin(a) * r + sin(u * 5. + t * .1) * 16., cos(a) * r + sin(u * 7. + uPhase) * .02 * uLong);
  return mix(p, roll, k);
}
void main() {
  vec2 at = position.xy;
  vec3 p = hang(at), pu = hang(at + vec2(.003, 0.)), pv = hang(at + vec2(0., .012));
  vN = mat3(modelMatrix) * normalize(cross(pu - p, pv - p));
  vec4 w = modelMatrix * vec4(p, 1.), e = viewMatrix * w;
  vAt = at; vWorld = w.xyz; vPlace = p.xy; vDepth = -e.z;
  gl_Position = projectionMatrix * e;
}
`
export const veilFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
precision highp sampler2D;
in vec2 vAt; in vec3 vWorld; in vec3 vN; in vec2 vPlace; in float vDepth;
out vec4 outColor;
uniform sampler3D uNoise;
uniform float uClock; uniform float uPhase; uniform float uFurl; uniform float uLong; uniform vec4 uTouch; uniform float uLined;
${airGLSL}
${afterGLSL}
void main() {
  vec3 V = normalize(cameraPosition - vWorld), N = normalize(vN);
  if (dot(N, V) < 0.) N = -N;
  float dist = distance(cameraPosition, vWorld), close = 1. - smoothstep(300., 2600., dist);
  float ndv = clamp(dot(N, V), 0., 1.), graze = 1. - ndv;
  float n1 = texture(uNoise, vec3(vPlace / 900., uPhase + uClock * .004)).r, n2 = texture(uNoise, vec3(vPlace / vec2(90., 260.), uPhase)).g;
  // The hem is frayed into strands and the ends taper away.
  float hem = 1. - smoothstep(.80, 1., vAt.y + (texture(uNoise, vec3(vPlace.x / 60., .3, uPhase)).g - .5) * .30);
  float ends = smoothstep(0., .05, vAt.x) * smoothstep(1., .95, vAt.x);
  float body = mix(hem, 1., uFurl) * ends;
  if (body < .01) discard;
  // Fine ribs run from top to hem, with a few strong ones to hang by.
  float x = vPlace.x + sin(vAt.y * 5. + uPhase) * 6., w1 = fwidth(x);
  float fine = pow(.5 + .5 * cos(x * .52), 6.) * smoothstep(5., 1., w1) * .6;
  float strong = pow(.5 + .5 * cos(x * .062), 40.) * smoothstep(60., 14., w1);
  float rib = max(fine, strong);
  // Soap-film colour, shifting as you move and as she does.
  float thick = ndv * .9 + vAt.y * .8 + vAt.x * 1.6 + n1 * .9 + uClock * .012;
  vec3 film = vec3(.74, .70, .72) + vec3(.27, .23, .29) * cos(6.283 * (vec3(0., .36, .62) + thick * .62));
  vec3 skin = mix(vec3(.95, .84, .76), film, .62 + .30 * uLined);
  float mu = clamp(dot(-V, uKey), 0., 1.), through = abs(dot(N, uKey));
  float sunD = sunDepth(vWorld.y);
  vec3 c = skin * (uKeyColor * (.045 * through + .16 * pow(mu, 3.) + .5 * pow(mu, 24.)) * sunD + uAmbient * .55 + uHorizon * .22);
  c += film * (uHorizon * .55 + uKeyColor * .03) * pow(graze, 2.);
  c += vec3(1., .93, .86) * uKeyColor * pow(clamp(dot(N, normalize(V + uKey)), 0., 1.), 50.) * .10;
  c *= .82 + .3 * n2;
  // Your wake: rings of colour that run the whole length of her.
  float age = uTouch.w, r = length(vPlace - uTouch.xy) / 1000.;
  float wave = 0.;
  for (int i = 0; i < 3; i++) wave += exp(-pow((r - age * .24 + float(i) * .10) / .032, 2.)) * exp(-age * .30) * step(0., age * .24 - float(i) * .10);
  vec3 bright = .6 + .4 * cos(6.283 * (vec3(0., .33, .66) + r * 1.4 - age * .15));
  c += bright * wave * .6;
  // Her own light at night, only a breath of it.
  float night = 1. - uDay;
  c += mix(vec3(.12, .50, .62), vec3(.45, .22, .62), n1) * night * (.10 + .5 * rib + .5 * pow(graze, 3.)) * (.7 + .3 * sin(uClock * .5 + vAt.x * 9.));
  float a = body * clamp(.14 + .34 * pow(graze, 1.5) + .34 * rib + .16 * smoothstep(.45, .7, n1) + wave * .3 + .10 * uLined + .6 * uFurl + .25 * pow(mu, 6.), 0., .93);
  c = mix(c, hazeColor(-V, vWorld.y), hazeAmount(dist, cameraPosition.y, vWorld.y));
  a *= seen(gl_FragCoord.xy / uFrame, dist, vDepth) * smoothstep(17000., 13000., dist) * smoothstep(3., 26., dist);
  outColor = vec4(print(c) * a, a);
}
`
