import { defineStore } from 'pinia'
import { ref } from 'vue'

export const THEMES = [
  { id: 'obsidian', name: 'Dark Obsidian', description: 'Deep graphite with aurora glass', mode: 'dark' },
  { id: 'daylight', name: 'Daylight Frost', description: 'High-luminosity, WCAG AA surfaces', mode: 'light' },
  { id: 'darkroom', name: 'Darkroom Focus', description: '620 nm amber for night work', mode: 'dark' },
  { id: 'eco', name: 'Eco-Glass', description: 'Matte, low-GPU, locked 60 FPS', mode: 'dark' }
]

export const useThemeStore = defineStore('theme', () => {
  const theme = ref(localStorage.getItem('flow-theme') ?? 'obsidian')
  const lowGpu = ref(false)
  const effectiveTheme = ref(theme.value)

  const apply = (next) => {
    theme.value = next
    effectiveTheme.value = lowGpu.value ? 'eco' : next
    document.documentElement.dataset.theme = effectiveTheme.value
    document.documentElement.style.colorScheme = THEMES.find((entry) => entry.id === effectiveTheme.value)?.mode ?? 'dark'
    localStorage.setItem('flow-theme', next)
  }

  const setLowGpu = (value) => {
    lowGpu.value = Boolean(value)
    apply(theme.value)
  }

  apply(theme.value)

  return { theme, lowGpu, effectiveTheme, themes: THEMES, apply, setLowGpu }
})
