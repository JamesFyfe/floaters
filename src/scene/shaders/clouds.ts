import { spotTuning } from '../../config/tuning.ts'
import { airGLSL, rayGLSL } from './common.ts'

/** Marches through the cloud decks into a small picture: light gathered and how much shows through. */
export const cloudFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
#define EYE ${spotTuning.eye.toFixed(1)}
#define CREST ${spotTuning.crest.toFixed(1)}
#define EDGE ${spotTuning.edge.toFixed(1)}
#define TOP ${spotTuning.top.toFixed(1)}
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDepth;
uniform sampler3D uNoise;
uniform sampler2D uWeather;
uniform sampler2D uSceneDepth;
uniform float uJitter;
uniform int uSteps;
uniform vec2 uSpot;
uniform float uCloudTop;
${airGLSL}
${rayGLSL}

float shape(float y, float n, float base, float top, float cover) {
  float h = (y - base) / (top - base);
  if (h <= 0. || h >= 1.) return 0.;
  float profile = smoothstep(0., .14, h) * (1. - smoothstep(.5, 1., h));
  return max(0., n * (.45 + .55 * profile) * min(1., profile * 3.) - (1. - cover)) / cover;
}

float density(vec3 p, float lod, bool fine) {
  if (p.y > uCloudTop) return 0.;
  vec2 w = textureLod(uWeather, p.xz / 64000., 0.).rg;
  float d = 0.;
  vec2 rel = p.xz - uSpot;
  float sr = length(rel);
  if (sr < EDGE && p.y > -3400.) {
    // The Red Spot: the same noise, wound round its middle so the wall streams.
    float a = 5200. / (sr + 1400.) * 1.9 + uTime * .012;
    vec2 wound = mat2(cos(a), sin(a), -sin(a), cos(a)) * rel;
    float n = textureLod(uNoise, vec3(wound.x, p.y * .8, wound.y) / 8000., lod).r;
    float top = -1700. + (TOP + 1700.) * smoothstep(EYE, CREST, sr) * (1. - .72 * smoothstep(6200., EDGE, sr));
    d = shape(p.y, n, -3400., top + (n - .6) * 1500., .80);
  } else if (p.y > -1500. && p.y < 3000.) {
    float n = textureLod(uNoise, p / 8000., lod).r;
    d = shape(p.y, n, -1500., -600. + 3500. * w.r * w.r, (.44 + .30 * w.r) * (1. - w.g * .85));
  }
  if (p.y < -1700. && p.y > -7000.) {
    // Canyons: walls that keep their plan from top to bottom, narrowing as they rise.
    float h = (p.y + 7000.) / 5300.;
    float plan = textureLod(uNoise, vec3(p.x, 2900., p.z) / 8000., lod).r;
    float rough = textureLod(uNoise, vec3(p.x, p.y * 2.2, p.z) / 4000. + .37, lod).r - .6;
    float edge = .625 + .075 * h * h + .12 * smoothstep(.75, 1., h);
    d = max(d, smoothstep(0., .055, plan + rough * .3 - edge) * .55);
    d = max(d, smoothstep(-5600., -7000., p.y) * .10);
  }
  if (p.y < -6200.) d = max(d, smoothstep(-6200., -8800., p.y) * .02);
  if (d > 0. && fine) {
    float e = textureLod(uNoise, p / 1000. + vec3(0., uTime * .004, 0.), lod).g;
    float e2 = textureLod(uNoise, p / 4000. + vec3(.5), lod).g;
    float e3 = textureLod(uNoise, p / 330. + vec3(.2, uTime * .009, .6), lod).g;
    d = max(0., d - (e * .24 + e2 * .14 + e3 * .11) * (1. - d) * 1.15);
  }
  return min(1., d * 3.2);
}

float phase(float mu) {
  float g = .72, h = -.18;
  float a = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
  float b = (1. - h * h) / pow(1. + h * h - 2. * h * mu, 1.5);
  return mix(b, a, .42) * .25;
}

vec3 tint(float y, float n, float tall) {
  vec3 cream = vec3(1., .955, .875), honey = vec3(.98, .77, .52), rust = vec3(.74, .37, .18), slate = vec3(.34, .40, .47);
  vec3 c = mix(honey, cream, smoothstep(-1000., 800., y + n * 500.) * smoothstep(.02, .55, tall + .12));
  c = mix(vec3(.90, .52, .30), c, smoothstep(-1300., 100., y + tall * 900.));
  vec3 strata = mix(rust, vec3(.93, .66, .40), smoothstep(.1, .9, sin(y * .0125 + sin(y * .0047) * 2. + n * 2.) * .5 + .5) * .75);
  c = mix(strata, c, smoothstep(-2100., -1100., y));
  return mix(slate, c, smoothstep(-6600., -4700., y));
}

void main() {
  vec3 dir = rayDir(vUv);
  float raw = textureLod(uSceneDepth, vUv, 0.).r;
  float scene = raw >= 1. ? 1e6 : rayLength(raw, vUv);
  float tMin = 0., tMax = min(scene, 46000.);
  // Skip the clear air above the tallest cloud.
  if (uCam.y > uCloudTop) {
    if (dir.y >= -.0005) tMax = 0.;
    else tMin = (uCam.y - uCloudTop) / -dir.y;
  } else if (dir.y > .0005) tMax = min(tMax, (uCloudTop - uCam.y) / dir.y);
  if (dir.y < -.0005) tMax = min(tMax, (uCam.y + 10500.) / -dir.y);

  float mu = dot(dir, uKey);
  float ph = phase(mu);
  float T = 1., seen = 0., seenW = 0.;
  vec3 S = vec3(0.);
  float t = tMin + 12. + uJitter * 0.;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJitter);
  float stepLen = max(34., t * .035);
  t += stepLen * jitter;
  float empty = 0.;
  for (int i = 0; i < uSteps; i++) {
    if (t > tMax || T < .015) break;
    vec3 p = uCam + dir * t;
    float lod = clamp(log2(t / 9000.), 0., 3.);
    float d = density(p, lod, t < 16000.);
    float grow = max(34., t * (3.1 / float(uSteps)));
    if (d > .003) {
      empty = 0.;
      float ds = min(grow, tMax - t + 1.);
      // How much sun gets here.
      float od = 0., ls = 70.;
      vec3 lp = p;
      for (int j = 0; j < 4; j++) {
        lp += uKey * ls;
        od += density(lp, lod + 1., false) * ls;
        ls *= 2.1;
      }
      float ext = .0085;
      float direct = exp(-od * ext * .75) * .75 + exp(-od * ext * .16) * .25;
      float powder = mix(1., 1. - exp(-d * 6.), .5 - .4 * max(mu, 0.));
      vec3 col = tint(p.y, d, textureLod(uWeather, p.xz / 64000., 0.).r);
      float red = 1. - smoothstep(EDGE * .72, EDGE * 1.15, length(p.xz - uSpot));
      float band = sin(p.y * .006 + length(p.xz - uSpot) * .004 + d * 2.) * .5 + .5;
      col = mix(col, mix(vec3(.56, .11, .05), vec3(.93, .38, .21), band * .75), red * smoothstep(-6000., -3000., p.y));
      float open = skyDepth(p.y);
      vec3 light = uKeyColor * direct * powder * (ph + .075) * sunDepth(p.y) * 1.52;
      float up = clamp((p.y + 1500.) / 3800., 0., 1.);
      light += (uAmbient * vec3(.86, .94, 1.16) * mix(.17, .70, up) + uHorizon * .06) * open * mix(1., .72, d);
      float deep = smoothstep(-3600., -5600., p.y);
      // Down here the sun is gone, so shape comes from what little falls from straight above.
      float roof = deep > 0. ? exp(-3.2 * density(p + vec3(0., 260., 0.), lod + .5, false)) : 1.;
      light += murk(p.y) * mix(.45, .35 + 3.2 * roof * roof, deep);
      vec3 fl = uFlash.xyz - p;
      light += vec3(.75, .85, 1.25) * uFlash.w * exp(-length(fl) / 900.) * 7.;
      vec3 lit = col * light;
      float hz = hazeAmount(t, uCam.y, p.y);
      hz = max(hz, smoothstep(-6500., -7600., p.y) * .94);
      lit = mix(lit, hazeColor(dir, mix(uCam.y, p.y, .6)), hz);
      float a = 1. - exp(-d * ext * ds);
      S += T * a * lit;
      seen += T * a * t; seenW += T * a;
      T *= 1. - a;
      t += grow;
    } else {
      empty += 1.;
      t += grow * min(2.2, 1. + empty * .3);
    }
  }
  outColor = vec4(S, T);
  // In kilometres, so half floats can hold it: some phones can't draw to full ones.
  outDepth = vec4((seenW > .01 ? seen / seenW : min(tMax, 30000.)) * .001, min(scene, 1e6) * .001, 0., 1.);
}
`

/** Blends each new picture into the last, moved to where the camera now looks. */
export const temporalFragment = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uNow;
uniform sampler2D uNowDepth;
uniform sampler2D uHistory;
uniform mat4 uPrevViewProj;   // relative to the camera's present place
uniform vec2 uTexel;
uniform float uKeep;
${rayGLSL}
void main() {
  vec4 now = texture(uNow, vUv);
  float dist = texture(uNowDepth, vUv).r * 1000.;
  vec4 clip = uPrevViewProj * vec4(rayDir(vUv) * dist, 1.);
  vec2 was = clip.xy / clip.w * .5 + .5;
  vec4 m1 = vec4(0.), m2 = vec4(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec4 s = texture(uNow, vUv + vec2(x, y) * uTexel);
    m1 += s; m2 += s * s;
  }
  m1 /= 9.;
  vec4 dev = sqrt(max(m2 / 9. - m1 * m1, vec4(0.)));
  vec4 old = clamp(texture(uHistory, was), m1 - dev * 1.6, m1 + dev * 1.6);
  float ok = step(0., was.x) * step(was.x, 1.) * step(0., was.y) * step(was.y, 1.) * step(0., clip.w);
  outColor = mix(now, old, uKeep * ok);
}
`
