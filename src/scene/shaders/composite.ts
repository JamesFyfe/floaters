import { airGLSL, rayGLSL } from './common.ts'

/** Puts sky, creatures and clouds together, then finishes the picture. */
export const compositeFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uSceneDepth;
uniform sampler2D uClouds;
uniform sampler2D uCloudDepth;
uniform sampler2D uBloom;
uniform vec2 uCloudTexel;
uniform vec3 uMoonDir;
uniform vec4 uMoons[4];
uniform vec3 uMoonTint[4];
uniform float uFade;
uniform float uHot;
uniform float uSpeed;
uniform sampler3D uNoise;
uniform vec3 uSunAt;   // the sun on the screen, and how much of its light to scatter
${airGLSL}
${rayGLSL}

float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
float h31(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }

vec3 stars(vec3 d) {
  vec3 c = vec3(0.);
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? 90. : 190.;
    vec3 q = d * s, id = floor(q), f = fract(q) - .5;
    float r = h31(id + float(i) * 17.);
    if (r > .955) {
      vec3 o = vec3(h31(id + 3.), h31(id + 7.), h31(id + 11.)) - .5;
      float m = exp(-dot(f - o * .6, f - o * .6) * 90.);
      c += m * mix(vec3(1., .8, .62), vec3(.7, .82, 1.), h31(id + 5.)) * pow((r - .955) / .045, 3.) * 2.4;
    }
  }
  float band = exp(-pow(dot(d, normalize(vec3(.4, .5, -.7))) * 3.6, 2.));
  return c * (1. + band) + band * vec3(.020, .022, .034);
}

vec3 sky(vec3 d, float y) {
  float e = d.y;
  vec3 c = mix(uHorizon, uZenith, 1. - exp(-max(e, 0.) * 4.2));
  float thin = smoothstep(2500., 7000., y);
  c = mix(c, uZenith * .55, thin * smoothstep(0., .5, e) * .7);
  float mu = max(dot(d, uSunDir), 0.);
  vec3 sunTint = uSunDir.y > -.1 ? mix(vec3(1., .42, .16), vec3(1., .86, .64), smoothstep(0., .4, uSunDir.y)) : vec3(0.);
  float up = smoothstep(-.12, .02, uSunDir.y);
  c += sunTint * up * (pow(mu, 9.) * .30 + pow(mu, 90.) * .45 + pow(mu, 900.) * 1.1);
  c += sunTint * up * smoothstep(.99990, .99996, mu) * 60.;
  // High thin ice cloud, combed out by the wind.
  if (e > .015) {
    vec2 q = (uCam.xz + d.xz / (e + .07) * 9000.) / 64000.;
    float w0 = texture(uNoise, vec3(q * 1.6, .11)).r;
    q += vec2(w0 - .5, (w0 - .5) * .35) * .10;
    q = mat2(.985, .17, -.17, .985) * q;
    float w1 = texture(uNoise, vec3(q * vec2(1.5, 3.2), .30 + uTime * .0006)).r;
    float w2 = texture(uNoise, vec3(q * vec2(4., 26.) + w1 * .12, .62)).r;
    float w3 = texture(uNoise, vec3(q * vec2(9., 74.) + w1 * .22 + w0 * .2, .17)).r;
    float wisp = smoothstep(.52, 1.02, w1 * .8 + (w0 - .5) * .9) * smoothstep(.25, .85, w2 * .62 + w3 * .42) * smoothstep(.015, .16, e) * (1. - .55 * smoothstep(.5, 1., e));
    vec3 lit = uHorizon * .85 + uKeyColor * (.045 + .16 * pow(mu, 5.));
    c = mix(c, lit, wisp * .62);
  }
  // Night
  float night = 1. - uDay;
  float clear = smoothstep(-.02, .25, e) * max(night, thin * .35);
  c += stars(d) * clear;
  // Jupiter's dust ring, a faint line across the sky
  float ring = abs(dot(d, normalize(vec3(.05, .32, .95))));
  c += vec3(.42, .33, .26) * exp(-ring * 260.) * .16 * smoothstep(.0, .2, e) * (night + .15);
  // Aurora, far off toward the pole
  float a = smoothstep(.25, 1., -d.z) * smoothstep(.03, .16, e) * exp(-e * 5.);
  float az = atan(d.x, -d.z);
  float wave = az * 5. + sin(az * 9. - uTime * .04) * .7 + sin(az * 23. + uTime * .06) * .25;
  float fold = pow(sin(wave + uTime * .03) * .5 + .5, 2.) * (.55 + .45 * sin(az * 90. + sin(az * 31. + uTime * .2) * 3.));
  c += mix(vec3(.10, .55, .50), vec3(.32, .22, .85), smoothstep(.05, .4, e)) * a * fold * night * .5;
  for (int i = 0; i < 4; i++) {
    vec3 m = uMoons[i].xyz; float r = uMoons[i].w;
    float k = dot(d, m);
    if (k > 1. - r * r) {
      vec3 off = (d - m * k) / r;
      float rr = dot(off, off);
      if (rr < 1.) {
        vec3 n = normalize(off - m * sqrt(1. - rr));
        float lit = max(dot(n, uSunDir), 0.) + .02;
        float spots = .75 + .25 * sin(n.x * 9. + float(i) * 4.) * sin(n.y * 11. + 2.) + .12 * sin(n.z * 23.);
        float edge = smoothstep(1., .93, rr);
        c = mix(c, uMoonTint[i] * lit * spots * mix(1.5, .5, uDay) + c * mix(.1, 1., uDay), edge);
      }
    }
  }
  // Below the horizon and down in the depths the sky is only thick air.
  vec3 below = hazeColor(d, min(y, 0.) - 2600. * smoothstep(0., -.5, e));
  c = mix(c, below, smoothstep(.012, -.05, e));
  float deep = 1. - smoothstep(-2600., 300., y);
  vec3 m = hazeColor(d, y - 3200. * smoothstep(0., -.24, e)) * (1. + max(e, 0.) * .9);
  // From inside the storm, what light there is comes down orange from above.
  m += vec3(.30, .135, .045) * smoothstep(-.05, .55, e) * smoothstep(-7600., -6000., y) * smoothstep(-3600., -5000., y) * (.15 + .85 * uDay) * .5;
  return mix(c, m, deep);
}

vec4 cloudsAt(vec2 uv, float dist) {
  // Pick low-resolution neighbours that saw the same thing this pixel sees, so edges stay clean.
  vec2 p = uv / uCloudTexel - .5, f = fract(p), b = (floor(p) + .5) * uCloudTexel;
  vec4 sum = vec4(0.); float w = 0.;
  for (int y = 0; y < 2; y++) for (int x = 0; x < 2; x++) {
    vec2 o = vec2(x, y), q = b + o * uCloudTexel;
    float bi = mix(1. - f.x, f.x, o.x) * mix(1. - f.y, f.y, o.y);
    float d = texture(uSceneDepth, q).r, s = d >= 1. ? 1e6 : rayLength(d, q);
    float k = bi / (1e-3 + abs(s - dist) / max(dist, 1.) * 6.) + 1e-5;
    sum += texture(uClouds, q) * k; w += k;
  }
  return sum / w;
}

vec3 film(vec3 x) {
  x *= .82;
  return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
}

void main() {
  vec3 dir = rayDir(vUv);
  float raw = texture(uSceneDepth, vUv).r;
  vec3 col; float dist = 1e6;
  vec4 sc = texture(uScene, vUv);
  if (raw < 1.) {
    dist = rayLength(raw, vUv);
    float y = uCam.y + dir.y * dist;
    // Edge pixels are part creature, part sky: alpha says how much of each.
    vec3 own = mix(sc.rgb / max(sc.a, .05), hazeColor(dir, mix(uCam.y, y, .5)), hazeAmount(dist, uCam.y, y));
    col = sc.a > .98 ? own : mix(sky(dir, uCam.y), own, sc.a);
  } else {
    col = sky(dir, uCam.y) * (1. - sc.a) + sc.rgb;
  }
  vec4 cl = cloudsAt(vUv, dist);
  col = col * cl.a + cl.rgb;
  // Lightning, the one thing drawn as pure light, burns through cloud when you are down there with it.
  if (raw >= 1. && sc.a < .002) col += sc.rgb * .09 * smoothstep(-2800., -4200., uCam.y) * (1. - cl.a);
  // Light spills round the clouds from the sun.
  if (uSunAt.z > 0.) {
    vec2 to = uSunAt.xy - vUv;
    float open = 0., n0 = h21(gl_FragCoord.xy + fract(uTime) * 17.);
    for (int i = 0; i < 14; i++) {
      vec2 s = vUv + to * ((float(i) + n0) / 14.);
      vec2 in_ = step(vec2(0.), s) * step(s, vec2(1.));
      open += texture(uClouds, s).a * mix(1., step(1., texture(uSceneDepth, s).r), in_.x * in_.y) ;
    }
    open /= 14.;
    float near = exp(-length(to * vec2(uTan.x / uTan.y, 1.)) * 2.1);
    col += uKeyColor * open * open * near * uSunAt.z * .19;
  }
  col += texture(uBloom, vUv).rgb * .6;
  vec2 q = vUv - .5;
  col *= 1. - dot(q, q) * (.66 + uSpeed * .5);
  col += vec3(1., .25, .05) * uHot * dot(q, q) * .5;
  col = film(col);
  col = pow(col, vec3(1. / 2.2));
  // Grade: deeper shadows, a little more colour.
  col = mix(col, col * col * (3. - 2. * col), .34);
  float grey = dot(col, vec3(.3, .55, .15));
  col = max(vec3(0.), mix(vec3(grey), col, 1.05));
  col += (h21(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .014;
  outColor = vec4(col * uFade, 1.);
}
`

export const bloomFragment = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uFrom;
uniform vec2 uDir;
uniform float uCut;
uniform sampler2D uVeil;   // how much cloud hides, so nothing behind one glows through it
void main() {
  vec3 c = vec3(0.); float w = 0.;
  for (int i = -6; i <= 6; i++) {
    float g = exp(-float(i * i) / 14.);
    vec3 s = texture(uFrom, vUv + uDir * float(i)).rgb;
    if (uCut > 0.) s *= texture(uVeil, vUv + uDir * float(i)).a;
    if (uCut > 0.) s = min(max(s - uCut, 0.), vec3(6.));
    c += s * g; w += g;
  }
  outColor = vec4(c / w, 1.);
}
`
