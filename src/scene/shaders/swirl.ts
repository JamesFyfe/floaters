/**
 * Draws the map of the main cloud deck once: bands pulled round into spirals by storms of three sizes.
 * It repeats every 64 km like the weather. r: relief, g: colour from rust to cream, b: how near a spiral's eye.
 */
export const swirlFragment = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform sampler3D uNoise;
vec3 h33(vec2 p, float s) {
  vec3 q = fract(vec3(p.xyx) * vec3(.1031, .1030, .0973) + s * .173);
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yzz) * q.zyx);
}
float eye = 0.;
// Turns the map round every storm of one size.
vec2 storms(vec2 uv, float n, float share, float reach, float turn) {
  vec2 g = uv * n, id = floor(g), at = g;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y);
    vec3 r = h33(mod(c, n), n);
    if (r.z > share) continue;
    vec2 o = c + .2 + .6 * r.xy, d = at - o;
    float size = reach * (.6 + .4 * r.x), k = length(d) / size;
    float a = turn * (r.y > .3 ? 1. : -1.) * exp(-k * k * 1.6) * (1.2 - .5 * r.z) / (k * 1.3 + .32);
    // Gone before the edge of the cells looked at, or the map would show their borders.
    a *= smoothstep(1.15, .6, length(g - o));
    at = o + mat2(cos(a), sin(a), -sin(a), cos(a)) * d;
    eye = max(eye, exp(-k * k * 14.) * mix(.6, 1., step(n, 12.)));
  }
  return at / n;
}
float n3(vec2 p, float z) { return texture(uNoise, vec3(p, z)).r; }
float f3(vec2 p, float z) { return texture(uNoise, vec3(p, z)).g; }
void main() {
  vec2 uv = vUv;
  uv += (vec2(n3(uv * 2., .13), n3(uv * 2., .57)) - .55) * .035;
  uv = storms(uv, 23., .60, .54, 3.3);
  uv = storms(uv, 11., .66, .56, 3.4);
  uv = storms(uv, 5., .75, .56, 2.4);
  float wob = n3(uv * vec2(3., 3.), .31) - .55;
  float band = sin(6.2832 * (uv.y * 5. + wob * .9)) * .5 + .5;
  // Streaks run along the bands, so round a storm they wind into its middle.
  float s1 = n3(uv * vec2(2., 9.), .21), s2 = n3(uv * vec2(4., 24.), .67), s3 = f3(uv * vec2(7., 60.), .43), s4 = f3(uv * vec2(15., 130.), .82);
  float lumps = f3(uv * vec2(22., 26.), .11);
  float hue = clamp(band * .62 + (s1 - .5) * 1.0 + (s2 - .5) * .55 + (s3 - .45) * .30 + (s4 - .45) * .16, 0., 1.);
  float relief = clamp(.10 + (s1 - .38) * .85 + (s2 - .4) * .55 + (s3 - .4) * .13 + (s4 - .4) * .05 + (lumps - .4) * .42 + (hue - .5) * .28 - eye * .30, 0., 1.);
  outColor = vec4(relief, hue, eye, 1.);
}
`
