<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import DepthPushModal from './DepthPushModal.vue'
import { FocusTimer, FOCUS_PHASES, formatFocusTime } from '../engines/focusTimer.js'
import { AudioEngine } from '../engines/audioEngine.js'
import { useSettingsStore } from '../stores/settings.js'
import { useSensorsStore } from '../stores/sensors.js'

const props = defineProps({ modelValue: Boolean, card: Object })
const emit = defineEmits(['update:modelValue', 'log', 'toast'])
const settings = useSettingsStore()
const sensors = useSensorsStore()
const audio = new AudioEngine()
const timer = new FocusTimer(settings.settings, {
  onState: (state) => { snapshot.value = { ...state } },
  onTick: (state) => { snapshot.value = { ...state } },
  onWorkComplete: ({ minutes }) => {
    if (settings.settings.autoLogTime) logTime(minutes)
    notify('Focus complete. Time for a mindful break.')
    sensors.pulse(24)
  },
  onPhaseChange: (state) => { notify(state.phase === FOCUS_PHASES.WORK ? 'Break complete — ready for the next focus block?' : 'Focus block complete. Step away for a moment.') }
})
const snapshot = ref({ ...timer.state })
const ambient = ref(settings.settings.ambient)
const volume = ref(settings.settings.ambientVolume)
const soundOn = ref(false)
const closing = ref(false)
let interval
const progress = computed(() => 1 - snapshot.value.remaining / snapshot.value.duration)
const circumference = 2 * Math.PI * 104
const phaseLabel = computed(() => ({ work: 'Focus', break: 'Short break', 'long-break': 'Long break' }[snapshot.value.phase]))
const breathingLabel = computed(() => snapshot.value.phase === FOCUS_PHASES.WORK ? 'Breathe in… and out' : 'Rest your eyes')
const logTime = (minutes) => {
  if (!props.card || minutes <= 0) return
  timer.markLogged(minutes * 60)
  emit('log', props.card.id, { minutes, kind: 'pomodoro', phase: snapshot.value.phase })
}
const notify = (message) => {
  if (settings.settings.notifications && 'Notification' in window && Notification.permission === 'granted') new Notification('FLOW-BOARDS Do-Mode', { body: message })
  else emit('toast', message)
}
const resetTimer = () => { const seconds = timer.unloggedSeconds(); if (seconds >= 60) logTime(Math.floor(seconds / 60)); timer.reset() }
const toggleSound = async () => {
  if (soundOn.value) { audio.stop(); soundOn.value = false; return }
  const started = await audio.start(ambient.value, volume.value).catch(() => false)
  if (started) { soundOn.value = true; settings.update({ ambient: ambient.value, ambientVolume: volume.value }) }
  else emit('toast', 'Ambient audio is unavailable in this browser')
}
const changeAmbient = async () => { if (soundOn.value) { await audio.start(ambient.value, volume.value); settings.update({ ambient: ambient.value }) } }
const close = () => {
  if (closing.value) return
  closing.value = true
  const seconds = timer.unloggedSeconds()
  if (props.card && seconds >= 60) {
    const minutes = Math.floor(seconds / 60)
    timer.markLogged(minutes * 60)
    emit('log', props.card.id, { minutes, kind: 'pomodoro', phase: snapshot.value.phase })
  }
  audio.stop()
  emit('update:modelValue', false)
}
watch(volume, (value) => { audio.setVolume(value); settings.update({ ambientVolume: value }) })
watch(() => props.modelValue, (open) => { if (open) { closing.value = false; snapshot.value = { ...timer.state } } else { timer.pause(); audio.stop(); soundOn.value = false } })
onMounted(() => { interval = setInterval(() => timer.tick(), 1000) })
onBeforeUnmount(() => { clearInterval(interval); audio.stop() })
</script>

<template>
  <DepthPushModal :model-value="modelValue" @update:model-value="($event) => { if (!$event) close() }" title="Do-Mode" :subtitle="card ? `Focusing on ${card.title}` : 'Choose a card to begin'" size="focus">
    <div v-if="card" class="focus-experience" :class="snapshot.phase" :style="{ '--motion': sensors.motionIntensity }">
      <div class="focus-ambient-glow" />
      <div class="focus-topline"><span class="focus-phase">{{ phaseLabel }}</span><span>Cycle {{ snapshot.cycle + 1 }} / {{ settings.settings.cyclesBeforeLongBreak }}</span></div>
      <div class="focus-ring-wrap"><svg class="focus-ring" viewBox="0 0 240 240"><circle cx="120" cy="120" r="104" class="ring-track" /><circle cx="120" cy="120" r="104" class="ring-progress" :stroke-dasharray="circumference" :stroke-dashoffset="circumference * (1 - progress)" /></svg><div class="focus-time"><strong>{{ formatFocusTime(snapshot.remaining) }}</strong><span>{{ snapshot.running ? 'In flow' : 'Ready when you are' }}</span></div></div>
      <p class="breathing-copy">{{ breathingLabel }}</p>
      <div class="focus-controls"><button class="focus-secondary" @click="resetTimer" aria-label="Reset timer">↺</button><button class="focus-play" @click="timer.toggle()">{{ snapshot.running ? 'Ⅱ' : '▶' }}</button><button class="focus-secondary" @click="timer.skip()" aria-label="Skip phase">↠</button></div>
      <div class="focus-card-context"><span class="label-chip">{{ card.priority }}</span><strong>{{ card.title }}</strong><span v-if="card.dueDate">Due {{ card.dueDate }}</span></div>
      <div class="ambient-controls"><button :class="{ active: soundOn }" @click="toggleSound"><span>{{ soundOn ? '♫' : '♪' }}</span>{{ soundOn ? 'Sound on' : 'Ambient sound' }}</button><select v-model="ambient" @change="changeAmbient"><option value="rain">Rain</option><option value="brown">Brown noise</option><option value="lofi">Lo-fi tones</option></select><input type="range" min="0" max="1" step="0.01" v-model.number="volume" aria-label="Ambient volume" /></div>
      <div class="focus-footer"><span>{{ snapshot.completedWorkSessions }} sessions complete</span><button class="text-button" @click="close">End session</button></div>
      <div class="breathing-dim" />
    </div>
  </DepthPushModal>
</template>
