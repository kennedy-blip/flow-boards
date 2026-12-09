export const CAPABILITIES = [
  { id: 'notifications', name: 'Notifications', detail: 'Due dates and Pomodoro phase changes', real: 'Notification API + scheduled reminders', fallback: 'In-app toast' },
  { id: 'storage', name: 'Offline vault', detail: 'Persistent IndexedDB storage', real: 'navigator.storage.persist()', fallback: 'Badge + export nudge' },
  { id: 'motion', name: 'Motion', detail: 'Stillness-reactive Do-Mode breathing', real: 'Kotlin FlowFocus significant-motion sensor', fallback: 'Manual intensity slider' },
  { id: 'haptics', name: 'Haptics', detail: 'Card snap and phase-change feedback', real: 'Kotlin FlowHaptics plugin', fallback: 'Visual pulse' },
  { id: 'microphone', name: 'Microphone', detail: 'Optional voice task capture', real: 'getUserMedia + Web Speech', fallback: 'Typed natural-language entry' },
  { id: 'gamepad', name: 'Gamepad', detail: 'Lean-back board navigation', real: 'W3C Gamepad API', fallback: 'On-screen direction pad' }
]

export const stateLabel = (state) => ({ active: 'ACTIVE', simulator: 'SIMULATOR ACTIVE', restricted: 'RESTRICTED', checking: 'CHECKING' }[state] ?? state.toUpperCase())
