<script setup>
import { ref } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useSensorsStore } from '../stores/sensors.js'
import { CAPABILITIES, stateLabel } from '../engines/permissionGatekeeper.js'
import { parseTaskNl } from '../engines/taskIntelligenceMirror.js'

const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast', 'create-card', 'gamepad-action'])
const sensors = useSensorsStore()
const listening = ref(false)
let recognition = null
let mediaStream = null

const request = async (id) => {
  if (id === 'notifications') {
    if (!('Notification' in window)) { emit('toast', 'Notifications are not supported in this browser'); return }
    const permission = await Notification.requestPermission()
    sensors.notifications = { state: permission === 'granted' ? 'active' : 'restricted', detail: permission, simulated: false }
  }
  if (id === 'storage' && navigator.storage?.persist) {
    const persisted = await navigator.storage.persist().catch(() => false)
    sensors.storage = { state: persisted ? 'active' : 'restricted', detail: persisted ? 'Persistent vault' : 'Browser denied persistence', simulated: false }
  }
  if (id === 'motion') {
    if (window.Capacitor?.Plugins?.FlowFocus) {
      const result = await window.Capacitor.Plugins.FlowFocus.start().catch(() => null)
      sensors.motion = { state: result?.active ? 'active' : 'restricted', detail: result?.active ? 'Kotlin significant-motion sensor' : result?.reason ?? 'Native sensor unavailable', simulated: false }
    } else await sensors.requestMotion()
  }
  if (id === 'haptics' && window.Capacitor?.Plugins?.FlowHaptics) {
    const result = await window.Capacitor.Plugins.FlowHaptics.tick({ duration: 18 }).catch(() => null)
    sensors.haptics = { state: result?.delivered ? 'active' : 'restricted', detail: result?.delivered ? 'Kotlin FlowHaptics plugin' : 'Native haptics unavailable', simulated: false }
  }
  if (id === 'microphone') await startVoice()
}
const startVoice = async () => {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SpeechRecognition || !navigator.mediaDevices?.getUserMedia) { emit('toast', 'Voice capture is unavailable; typed natural-language entry works fully'); return }
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true })
    mediaStream.getTracks().forEach((track) => track.stop())
    recognition = new SpeechRecognition(); recognition.continuous = false; recognition.interimResults = false; recognition.lang = 'en-US'
    recognition.onresult = (event) => {
      const text = event.results[0][0].transcript
      emit('create-card', parseTaskNl(text))
      emit('toast', `Voice task parsed: “${text}”`)
      sensors.microphone = { state: 'active', detail: 'Web Speech capture', simulated: false }
    }
    recognition.onerror = () => { sensors.microphone = { state: 'restricted', detail: 'Speech recognition failed', simulated: false }; emit('toast', 'Voice capture failed; typed entry remains available') }
    recognition.onend = () => { listening.value = false }
    listening.value = true; sensors.microphone = { state: 'active', detail: 'Listening…', simulated: false }; recognition.start()
  } catch { sensors.microphone = { state: 'restricted', detail: 'Microphone permission denied', simulated: false }; emit('toast', 'Microphone permission denied') }
}
const pad = (action) => emit('gamepad-action', action)
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Sensor gatekeeper" eyebrow="Real capabilities · honest fallbacks" width="470px">
    <p class="gatekeeper-intro">Every badge reflects the actual browser or native capability. Simulators are always labeled and never pretend to be hardware.</p>
    <div class="capability-list"><section v-for="item in CAPABILITIES" :key="item.id" class="capability-card"><div class="capability-head"><span class="capability-icon">{{ { notifications: '♢', storage: '▤', motion: '◎', haptics: '≋', microphone: '●', gamepad: '⊞' }[item.id] }}</span><div><strong>{{ item.name }}</strong><small>{{ item.detail }}</small></div><span class="sensor-badge" :class="sensors.capabilities[item.id].state">{{ stateLabel(sensors.capabilities[item.id].state) }}</span></div><p class="capability-detail">{{ sensors.capabilities[item.id].detail || item.real }}</p><div class="capability-paths"><span><b>Real</b> {{ item.real }}</span><span><b>Fallback</b> {{ item.fallback }}</span></div><div class="capability-actions"><button class="secondary-button compact" @click="request(item.id)">{{ item.id === 'microphone' && listening ? 'Listening…' : 'Enable real' }}</button><button class="text-button" @click="sensors.simulate(item.id)">Use simulator</button></div><div v-if="item.id === 'motion'" class="motion-slider"><label>Simulator intensity <strong>{{ Math.round(sensors.motionIntensity * 100) }}%</strong></label><input type="range" min="0.05" max="1" step="0.01" v-model.number="sensors.motionIntensity" @input="sensors.motion.state === 'simulator' && sensors.simulate('motion')" /></div></section></div>
    <div class="gamepad-panel"><div><strong>On-screen gamepad</strong><small>Same actions as a W3C controller</small></div><div class="dpad"><button @click="pad('up')">↑</button><button @click="pad('left')">←</button><button @click="pad('open')">A</button><button @click="pad('right')">→</button><button @click="pad('down')">↓</button></div><div class="shoulder-buttons"><button @click="pad('move-left')">Move card ←</button><button @click="pad('move-right')">Move card →</button></div></div>
  </DrawerShell>
</template>
