precision mediump float;
varying vec2 vUv;
uniform float uTime;
uniform vec3 uAccent;
void main() {
  vec2 p = vUv - 0.5;
  float pulse = 0.5 + 0.5 * sin(uTime * 0.7 + length(p) * 8.0);
  float alpha = smoothstep(0.5, 0.0, length(p)) * (0.035 + pulse * 0.018);
  gl_FragColor = vec4(uAccent, alpha);
}
