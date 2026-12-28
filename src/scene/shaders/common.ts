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
