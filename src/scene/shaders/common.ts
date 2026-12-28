/** GLSL shared by everything that sits in the air: light, haze and how deep air dims the sun. */
export const airGLSL = /* glsl */ `
uniform vec3 uKey;        // direction to the sun, or the moon at night
uniform vec3 uKeyColor;
uniform vec3 uSunDir;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uAmbient;
uniform float uDay;
uniform float uTime;
uniform vec4 uFlash;      // lightning: where, and how bright

float sunDepth(float y) { return exp(min(y + 500., 0.) / 1500.); }
float skyDepth(float y) { return exp(min(y + 500., 0.) / 2100.); }

// What the air itself looks like at a height: cream, then rust, then storm grey, then almost nothing.
vec3 murk(float y) {
  vec3 rust = vec3(.25, .085, .042), storm = vec3(.040, .044, .078), dark = vec3(.030, .014, .010);
  vec3 c = mix(storm, rust, smoothstep(-5600., -3300., y));
  c = mix(dark, c, smoothstep(-9300., -7000., y));
  float lit = dot(uAmbient, vec3(.45)) + dot(uKeyColor, vec3(.06));
  return c * (lit * .62 + .035);
}
vec3 hazeColor(vec3 dir, float y) {
  float mu = max(dot(dir, uSunDir), 0.);
  vec3 c = uHorizon * (.80 + .75 * pow(mu, 5.) * uDay);
  return mix(murk(y), c, smoothstep(-2900., -100., y));
}
float hazeRate(float y) {
  float r = mix(1. / 15000., 1. / 50000., smoothstep(-3500., 1500., y));
  r = mix(1. / 3000., r, smoothstep(-6500., -4000., y));
  return mix(1. / 1300., r, smoothstep(-9500., -7600., y));
}
float hazeAmount(float d, float y0, float y1) {
  return 1. - exp(-d * mix(hazeRate(y0), hazeRate(y1), .5));
}
`

/**
 * For things drawn after the clouds. `seen` is how much of something at a distance the clouds and creatures
 * leave showing at a place on the screen, and `print` matches the finished picture's colours.
 */
export const afterGLSL = /* glsl */ `
uniform sampler2D uClouds; uniform sampler2D uCloudDepth; uniform highp sampler2D uSceneDepth;
uniform vec2 uFrame; uniform vec2 uNearFar; uniform float uFade;
float seen(vec2 uv, float dist, float depth) {
  float raw = textureLod(uSceneDepth, uv, 0.).r;
  float solid = uNearFar.x * uNearFar.y / (uNearFar.y - raw * (uNearFar.y - uNearFar.x));
  float open = raw >= 1. ? 1. : smoothstep(-20., 20., solid - depth);
  float T = textureLod(uClouds, uv, 0.).a, at = 0.;
  for (int i = 0; i < 4; i++) at += textureLod(uCloudDepth, uv + (vec2(i % 2, i / 2) - .5) * .008, 0.).r * 250.;
  return open * mix(1., T, smoothstep(at * .85, at * 1.25, dist));
}
vec3 print(vec3 x) {
  x *= .82;
  x = clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.);
  return pow(x, vec3(1. / 2.2)) * uFade;
}
`

export const fullscreenVertex = /* glsl */ `
out vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
`

/** Rays through each pixel, from the camera's basis scaled by its field of view. */
export const rayGLSL = /* glsl */ `
uniform mat4 uCamBasis;
uniform vec3 uCam;      // xz wrapped to the weather map
uniform vec2 uTan;
uniform float uNear;
uniform float uFar;
vec3 rayDir(vec2 uv) {
  vec2 p = (uv * 2. - 1.) * uTan;
  return normalize((uCamBasis * vec4(p, -1., 0.)).xyz);
}
float viewDepth(float d) { return uNear * uFar / (uFar - d * (uFar - uNear)); }
float rayLength(float d, vec2 uv) {
  vec2 p = (uv * 2. - 1.) * uTan;
  return viewDepth(d) * length(vec3(p, 1.));
}
`
