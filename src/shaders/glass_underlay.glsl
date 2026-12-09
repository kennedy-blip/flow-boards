precision highp float;
varying vec2 vUv;
uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uAccent;
uniform float uCompletion;
uniform float uVelocity;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 uv = vUv;
  vec2 p = uv - 0.5;
  p.x *= uResolution.x / max(uResolution.y, 1.0);
  float t = uTime * (0.035 + uVelocity * 0.09);
  float n = noise(p * 2.2 + vec2(t, -t * 0.7));
  float n2 = noise(p * 4.0 - vec2(t * 0.6, t));
  float glow = exp(-3.8 * length(p - vec2(sin(t) * 0.24, cos(t * 0.8) * 0.18)));
  float ribbon = smoothstep(0.25, 0.85, n * 0.7 + n2 * 0.3);
  vec3 base = vec3(0.025, 0.029, 0.045);
  vec3 color = base + uAccent * glow * (0.17 + ribbon * 0.12 + uCompletion * 0.035);
  color += uAccent * pow(max(0.0, 1.0 - length(p - vec2(0.38, -0.28))), 5.0) * 0.08;
  float vignette = smoothstep(1.15, 0.2, length(uv - 0.5));
  color *= 0.65 + vignette * 0.45;
  gl_FragColor = vec4(color, 0.96);
}
