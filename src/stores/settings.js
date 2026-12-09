import { defineStore } from 'pinia'
import { ref, watch } from 'vue'

const defaults = {
  preset: 'manager', workMinutes: 25, breakMinutes: 5, longBreakMinutes: 15,
  cyclesBeforeLongBreak: 4, autoLogTime: true, ambient: 'rain', ambientVolume: 0.35,
  breathing: true, notifications: false, reducedMotion: false, phoneFrame: false,
  showHints: true, weekStart: 1
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref({ ...defaults, ...JSON.parse(localStorage.getItem('flow-settings') ?? '{}') })
  watch(settings, (value) => localStorage.setItem('flow-settings', JSON.stringify(value)), { deep: true })
  const update = (patch) => Object.assign(settings.value, patch)
  const reset = () => Object.assign(settings.value, defaults)
  return { settings, update, reset, defaults }
})
