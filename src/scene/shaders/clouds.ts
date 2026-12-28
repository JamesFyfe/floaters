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
uniform float uGrow;   // step length for each metre of distance
uniform vec2 uShift;   // where in its pixel each ray goes this frame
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

float crease;   // how deep between lumps the last close look was: 0 in a fold, 1 on a crown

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
  if (d <= 0.) return 0.;
  if (fine) {
    // Billows: round lumps grow outward on lumps, at four sizes. Low down the same noise is turned
    // inside out, which frays the bases into wisps.
    float far = lod * .6;
    float e2 = textureLod(uNoise, p / 4100. + vec3(.5), far).g;
    float e1 = textureLod(uNoise, p / 1150. + vec3(0., uTime * .003, 0.), far).g;
    float e0 = textureLod(uNoise, p / 310. + vec3(.2, uTime * .008, .6), far).g;
    float e00 = textureLod(uNoise, p / 96. + vec3(.7, uTime * .02, .1), far).g * (1. - far);
    float lump = e2 * .42 + e1 * .33 + e0 * .18 + e00 * .07;
    lump = clamp((lump - .46) * 2.3 + .5, 0., 1.);
    crease = smoothstep(.24, .64, e1 * .46 + e0 * .30 + e2 * .24);
    float wisp = smoothstep(300., -1100., p.y) * smoothstep(-2400., -1400., p.y);
    float bite = mix(1. - lump, lump * .9, wisp * .75) * .86;
    d = max(0., (d * 2.0 - bite * (1. - d * .4)) / (1. - bite * .7));
  }
  return min(1., d * 3.4);
}

float phase(float mu) {
  float g = .72, h = -.18;
  float a = (1. - g * g) / pow(1. + g * g - 2. * g * mu, 1.5);
  float b = (1. - h * h) / pow(1. + h * h - 2. * h * mu, 1.5);
  return mix(b, a, .42) * .25;
}

vec3 tint(float y, float n, float tall) {
  vec3 cream = vec3(1., .955, .875), honey = vec3(.97, .72, .53), rust = vec3(.72, .32, .17), slate = vec3(.34, .40, .47);
  vec3 c = mix(honey, cream, smoothstep(-1000., 800., y + n * 500.) * smoothstep(.02, .55, tall + .12));
  c = mix(vec3(.86, .43, .27), c, smoothstep(-1300., 100., y + tall * 900.));
  vec3 strata = mix(rust, vec3(.93, .66, .40), smoothstep(.1, .9, sin(y * .0125 + sin(y * .0047) * 2. + n * 2.) * .5 + .5) * .75);
  c = mix(strata, c, smoothstep(-2100., -1100., y));
  return mix(slate, c, smoothstep(-6600., -4700., y));
}

void main() {
  vec2 at = vUv + uShift;
  vec3 dir = rayDir(at);
  float raw = textureLod(uSceneDepth, at, 0.).r;
  float scene = raw >= 1. ? 1e6 : rayLength(raw, at);
  float tMin = 0., tMax = min(scene, 46000.);
  // Skip the clear air above the tallest cloud.
  if (uCam.y > uCloudTop) {
    if (dir.y >= -.0005) tMax = 0.;
    else tMin = (uCam.y - uCloudTop) / -dir.y;
  } else if (dir.y > .0005) tMax = min(tMax, (uCloudTop - uCam.y) / dir.y);
  if (dir.y < -.0005) tMax = min(tMax, (uCam.y + 10500.) / -dir.y);

  float mu = dot(dir, uKey);
  // Light that has bounced once, a few times and many times inside the cloud.
  float ph0 = phase(mu), ph1 = mix(.0796, ph0, .5), ph2 = mix(.0796, ph0, .2);
  float T = 1., seen = 0., seenW = 0.;
  vec3 S = vec3(0.);
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))) + uJitter);
  float t = tMin + 12., last = 0.;
  t += max(30., t * uGrow * 3.) * jitter;
  bool inside = false, skin = false;
  int misses = 0;
  for (int i = 0; i < uSteps; i++) {
    if (t > tMax || T < .012) break;
    vec3 p = uCam + dir * t;
    float lod = clamp(log2(t / 11000.), 0., 3.);
    float grow = max(20., t * uGrow);
    if (!inside) {
      // Stride through clear air on the rough shape alone. At the first touch of cloud, step back and look closely.
      if (density(p, lod, false) > 0.) {
        inside = true; misses = 0;
        t = max(tMin + 12., t - last) + grow * .6 * jitter;
        continue;
      }
      last = grow * 3.;
      t += last;
      continue;
    }
    crease = .6;
    float d = density(p, lod, t < 34000.);
    float fold = mix(.34, 1.14, crease);
    if (d < .003) {
      skin = false;
      if (++misses > 6) { inside = false; last = 0.; }
      t += grow * .8;
      continue;
    }
    if (!skin) {
      // Close in on the very place the ray enters, so every frame agrees on where the surface is.
      skin = true;
      float a = max(tMin, t - grow * .8), b = t;
      for (int k = 0; k < 4; k++) {
        float m = (a + b) * .5;
        if (density(uCam + dir * m, lod, t < 34000.) > .003) b = m; else a = m;
      }
      t = b + grow * .3 * jitter;
      p = uCam + dir * t;
      crease = .6;
      d = density(p, lod, t < 34000.);
      fold = mix(.34, 1.14, crease);
    }
    misses = 0;
    // Small steps through the first skin of a cloud, where all the shape is; longer ones once inside.
    float ds = min(grow * mix(1.5, .34, smoothstep(.25, .95, T)), tMax - t + 1.);
    // How much sun gets here.
    float od = 0., ls = 38.;
    vec3 lp = p;
    for (int j = 0; j < 5; j++) {
      lp += uKey * ls;
      od += density(lp, lod + .5, j < 1 && t < 9000.) * ls;
      ls *= 1.9;
    }
    float ext = .019;
    vec3 col = tint(p.y, d, textureLod(uWeather, p.xz / 64000., 0.).r);
    float red = 1. - smoothstep(EDGE * .72, EDGE * 1.15, length(p.xz - uSpot));
    float band = sin(p.y * .006 + length(p.xz - uSpot) * .004 + d * 2.) * .5 + .5;
    col = mix(col, mix(vec3(.56, .11, .05), vec3(.93, .38, .21), band * .75), red * smoothstep(-6000., -3000., p.y));
    float open = skyDepth(p.y);
    float powder = mix(1. - exp(-d * 5. - od * ext * .5), 1., .45 + .4 * max(mu, 0.));
    float sun = exp(-od * ext) * ph0 + .46 * exp(-od * ext * .26) * ph1 + .20 * exp(-od * ext * .06) * ph2;
    // Light that has been through a lot of cloud comes out in the cloud's own colour.
    vec3 deepen = mix(vec3(1.), col, clamp(od * ext * .16, 0., .8));
    vec3 light = uKeyColor * deepen * sun * powder * mix(1., fold, .6) * sunDepth(p.y) * 1.22;
    float up = clamp((p.y + 1500.) / 3800., 0., 1.);
    light += (uAmbient * vec3(.80, .93, 1.22) * mix(.13, .50, up) + uHorizon * .06) * open * mix(1.15, .6, d) * fold;
    float deep = smoothstep(-3600., -5600., p.y);
    // Down here the sun is gone, so shape comes from what little falls from straight above.
    float roof = deep > 0. ? exp(-3.2 * density(p + vec3(0., 260., 0.), lod + .5, false)) : 1.;
    light += murk(p.y) * mix(.45, (.18 + 3.4 * roof * roof) * mix(.55, 1.1, crease), deep);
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
    t += ds;
  }
  outColor = vec4(S, T);
  // In kilometres, so half floats can hold it: some phones can't draw to full ones.
  outDepth = vec4((seenW > .01 ? seen / seenW : min(tMax, 30000.)) * .001, min(scene, 1e6) * .001, 0., 1.);
}
`

/**
 * Builds a sharp picture out of many small ones. Each frame's rays go through a slightly different part of
 * their pixels, and each point here takes most from the rays that passed closest to it, on top of what it
 * already had, moved to where the camera now looks.
 */
export const temporalFragment = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uNow;
uniform sampler2D uNowDepth;
uniform sampler2D uHistory;
uniform sampler2D uSceneDepth;
uniform mat4 uPrevViewProj;   // relative to the camera's present place
uniform vec2 uTexel;
uniform vec2 uShift;
uniform float uKeep;
${rayGLSL}
void main() {
  ivec2 size = textureSize(uNow, 0), i = clamp(ivec2(floor((vUv - uShift) / uTexel)), ivec2(0), size - 1);
  vec4 now = texelFetch(uNow, i, 0);
  vec4 near = texelFetch(uNowDepth, i, 0) * 1000.;
  vec2 off = vUv / uTexel - (vec2(i) + .5 + uShift / uTexel);
  float raw = textureLod(uSceneDepth, vUv, 0.).r, mine = raw >= 1. ? 1e6 : rayLength(raw, vUv);
  // A ray that stopped on a creature says nothing about the open sky beside it, and the other way round.
  float same = exp(-abs(near.g - mine) / min(near.g, mine) * 5.);
  float weight = exp(-dot(off, off) * 2.6) * mix(.04, 1., same);
  vec4 clip = uPrevViewProj * vec4(rayDir(vUv) * near.r, 1.);
  vec2 was = clip.xy / clip.w * .5 + .5;
  vec4 m1 = vec4(0.), m2 = vec4(0.), best = now; float most = same, cloudAt = near.r;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 j = clamp(i + ivec2(x, y), ivec2(0), size - 1);
    vec4 s = texelFetch(uNow, j, 0);
    m1 += s; m2 += s * s;
    float k = texelFetch(uNowDepth, j, 0).g * 1000., like = exp(-abs(k - mine) / min(k, mine) * 5.);
    if (like > most + .1) { most = like; best = s; }
    if (s.a < now.a) cloudAt = min(cloudAt, texelFetch(uNowDepth, j, 0).r * 1000.);
  }
  m1 /= 9.;
  vec4 dev = sqrt(max(m2 / 9. - m1 * m1, vec4(0.)));
  vec4 old = clamp(texture(uHistory, was), m1 - dev * 1.5, m1 + dev * 1.5);
  float ok = step(0., was.x) * step(was.x, 1.) * step(0., was.y) * step(was.y, 1.) * step(0., clip.w) * step(.01, uKeep);
  if (mine < 1e5) {
    // On a creature. Tendrils are thinner than the gaps between rays, so when none hit it, what matters is
    // whether the cloud the rays did find lies behind it.
    if (most < .5) best = mix(vec4(0., 0., 0., 1.), now, smoothstep(.75, 1., mine / max(cloudAt, 1.)));
    outColor = mix(old, best, .45);
    if (most < .5) outColor = best;
    return;
  }
  // New ground has no past, so take the nearest ray whole.
  outColor = mix(old, best, ok > .5 ? (1. - uKeep) * weight * 1.7 : 1.);
}
`
