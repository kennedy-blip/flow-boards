<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import fragmentSource from '../shaders/glass_underlay.glsl?raw'
import { useThemeStore } from '../stores/theme.js'
import { useSettingsStore } from '../stores/settings.js'

const theme = useThemeStore()
const settings = useSettingsStore()
const props = defineProps({ completion: { type: Number, default: 0 }, background: { type: String, default: 'aurora' } })
const canvas = ref(null)
const velocity = ref(0)
let frame = 0
let lastFrame = 0
let gl = null
let program = null
let uniforms = {}
const start = performance.now()

const hexToRgb = (hex) => {
  const value = hex.replace('#', '')
  const number = parseInt(value.length === 3 ? value.split('').map((char) => char + char).join('') : value, 16)
  return [(number >> 16 & 255) / 255, (number >> 8 & 255) / 255, (number & 255) / 255]
}

const compile = (type, source) => {
  const shader = gl.createShader(type)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
  return shader
}

const setup = () => {
  gl = canvas.value.getContext('webgl', { alpha: true, antialias: false, powerPreference: 'low-power' })
  if (!gl) return false
  const vertex = compile(gl.VERTEX_SHADER, `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main() { vUv = aPosition * 0.5 + 0.5; gl_Position = vec4(aPosition, 0.0, 1.0); }
  `)
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource)
  program = gl.createProgram()
  gl.attachShader(program, vertex)
  gl.attachShader(program, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
  gl.useProgram(program)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
  const position = gl.getAttribLocation(program, 'aPosition')
  gl.enableVertexAttribArray(position)
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)
  uniforms = {
    time: gl.getUniformLocation(program, 'uTime'), resolution: gl.getUniformLocation(program, 'uResolution'),
    accent: gl.getUniformLocation(program, 'uAccent'), completion: gl.getUniformLocation(program, 'uCompletion'),
    velocity: gl.getUniformLocation(program, 'uVelocity')
  }
  return true
}

const render = () => {
  const now = performance.now()
  if (gl && program && now - lastFrame >= 16.5) {
    lastFrame = now
    const dpr = Math.min(1.5, window.devicePixelRatio || 1)
    const width = Math.floor(canvas.value.clientWidth * dpr)
    const height = Math.floor(canvas.value.clientHeight * dpr)
    if (canvas.value.width !== width || canvas.value.height !== height) { canvas.value.width = width; canvas.value.height = height }
    gl.viewport(0, 0, width, height)
    gl.uniform1f(uniforms.time, (performance.now() - start) / 1000)
    gl.uniform2f(uniforms.resolution, width, height)
    const accent = theme.effectiveTheme === 'darkroom' ? [1, 0.28, 0.02] : theme.effectiveTheme === 'daylight' ? [0.48, 0.38, 0.95] : hexToRgb(document.documentElement.style.getPropertyValue('--accent') || '#8b7cff')
    gl.uniform3fv(uniforms.accent, accent)
    gl.uniform1f(uniforms.completion, props.completion / 100)
    gl.uniform1f(uniforms.velocity, velocity.value)
    gl.drawArrays(gl.TRIANGLES, 0, 6)
    velocity.value *= 0.94
  }
  if (theme.effectiveTheme !== 'eco' && !settings.settings.reducedMotion) frame = requestAnimationFrame(render)
}

const onPointerMove = (event) => {
  const now = performance.now()
  const previous = Number(canvas.value.dataset.lastX ?? event.clientX)
  velocity.value = Math.min(1, Math.abs(event.clientX - previous) / 35)
  canvas.value.dataset.lastX = String(event.clientX)
  document.documentElement.style.setProperty('--light-x', `${event.clientX}px`)
  document.documentElement.style.setProperty('--light-y', `${event.clientY}px`)
  canvas.value.dataset.lastMove = String(now)
}

onMounted(() => {
  try { setup() } catch { gl = null }
  if (theme.effectiveTheme !== 'eco' && !settings.settings.reducedMotion) render()
  window.addEventListener('pointermove', onPointerMove, { passive: true })
})
watch(() => [theme.effectiveTheme, settings.settings.reducedMotion], () => {
  cancelAnimationFrame(frame)
  if (theme.effectiveTheme !== 'eco' && !settings.settings.reducedMotion) render()
})
onBeforeUnmount(() => { cancelAnimationFrame(frame); window.removeEventListener('pointermove', onPointerMove) })
</script>

<template>
  <div class="glass-underlay" :class="`background-${background}`" aria-hidden="true">
    <canvas ref="canvas" />
    <div class="glass-grain" />
    <div class="glass-aurora glass-aurora-one" />
    <div class="glass-aurora glass-aurora-two" />
  </div>
</template>
