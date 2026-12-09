import { defineStore } from 'pinia'
import { onMounted, onBeforeUnmount, ref } from 'vue'

const capability = (state, detail = '') => ({ state, detail, simulated: state === 'simulator' })

export const useSensorsStore = defineStore('sensors', () => {
  const notifications = ref(capability('checking'))
  const storage = ref(capability('checking'))
  const motion = ref(capability('checking'))
  const haptics = ref(capability('checking'))
  const microphone = ref(capability('checking'))
  const gamepad = ref(capability('checking'))
  const motionIntensity = ref(0.35)
  const listening = ref(false)
  let orientationHandler
  let nativeMotionListener

  const toast = (message) => window.dispatchEvent(new CustomEvent('flow-toast', { detail: message }))

  const detect = async () => {
    if ('Notification' in window) {
      notifications.value = capability(Notification.permission === 'granted' ? 'active' : 'restricted', Notification.permission)
    } else notifications.value = capability('restricted', 'Notification API unavailable')

    if ('storage' in navigator && navigator.storage?.persisted) {
      const persisted = await navigator.storage.persisted().catch(() => false)
      storage.value = capability(persisted ? 'active' : 'restricted', persisted ? 'Persistent vault' : 'Session vault')
    } else storage.value = capability('restricted', 'Storage API unavailable')

    if ('DeviceOrientationEvent' in window) motion.value = capability('restricted', 'Permission required')
    else motion.value = capability('restricted', 'No orientation sensor')

    const capacitor = window.Capacitor
    const nativeHaptics = capacitor?.Plugins?.FlowHaptics
    const nativeFocus = capacitor?.Plugins?.FlowFocus
    if (nativeHaptics) {
      const available = await nativeHaptics.available().catch(() => null)
      haptics.value = capability(available?.available ? 'active' : 'restricted', available?.available ? 'Native FlowHaptics vibrator' : 'No native vibrator')
    } else haptics.value = capability('restricted', 'Web fallback')
    if (nativeFocus) {
      const status = await nativeFocus.getStatus().catch(() => null)
      motion.value = capability(status?.sensorAvailable ? 'restricted' : 'restricted', status?.sensorAvailable ? 'Native sensor available; start to activate' : 'No significant-motion sensor')
      const listener = nativeFocus.addListener('motion', (event) => { if (event.intensity != null) motionIntensity.value = Number(event.intensity) })
      nativeMotionListener = await listener.catch(() => null)
    }

    microphone.value = capability('getUserMedia' in navigator ? 'restricted' : 'restricted', 'Optional voice input')
    gamepad.value = capability('getGamepads' in navigator ? 'restricted' : 'restricted', 'Connect a gamepad')
  }

  const simulate = async (name) => {
    if (name === 'notifications') {
      notifications.value = capability('simulator', 'In-app toast reminders')
      toast('Notification simulator active — reminders appear in-app')
    }
    if (name === 'storage') {
      if (navigator.storage?.persist) await navigator.storage.persist().catch(() => false)
      storage.value = capability('simulator', 'Vault badge active; export nudge enabled')
      toast('Storage simulator active — your vault remains in IndexedDB')
    }
    if (name === 'motion') {
      motion.value = capability('simulator', `Manual intensity ${Math.round(motionIntensity.value * 100)}%`)
      toast('Motion simulator active — use the intensity slider')
    }
    if (name === 'haptics') {
      haptics.value = capability('simulator', 'Visual pulse feedback')
      if (navigator.vibrate) navigator.vibrate(18)
      toast('Haptics simulator active — visual pulses enabled')
    }
    if (name === 'microphone') {
      microphone.value = capability('simulator', 'Typed entry remains available')
      toast('Voice capture is optional; typed NL entry is fully available')
    }
    if (name === 'gamepad') {
      gamepad.value = capability('simulator', 'On-screen review pad')
      toast('Gamepad simulator active — use the on-screen direction pad')
    }
  }

  const requestMotion = async () => {
    try {
      if (typeof DeviceOrientationEvent?.requestPermission === 'function') {
        const permission = await DeviceOrientationEvent.requestPermission()
        if (permission !== 'granted') throw new Error('Permission denied')
      }
      orientationHandler = (event) => {
        const intensity = Math.min(1, Math.max(0.08, Math.abs(event.gamma ?? 0) / 45))
        motionIntensity.value = intensity
      }
      window.addEventListener('deviceorientation', orientationHandler)
      motion.value = capability('active', 'Device orientation stream')
      return true
    } catch {
      motion.value = capability('restricted', 'Permission denied')
      return false
    }
  }

  const pulse = (pattern = 12) => {
    if (haptics.value.state === 'active' && window.Capacitor?.Plugins?.FlowHaptics) {
      window.Capacitor.Plugins.FlowHaptics.tick({ duration: pattern }).catch(() => {})
    } else if (haptics.value.state === 'simulator') {
      document.documentElement.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.08)' }, { filter: 'brightness(1)' }], { duration: 180 })
      if (navigator.vibrate) navigator.vibrate(pattern)
    }
  }

  let gamepadFrame
  const onGamepadConnected = () => { gamepad.value = capability('active', 'W3C Gamepad connected') }
  const onGamepadDisconnected = () => { gamepad.value = capability('restricted', 'Gamepad disconnected') }
  const startGamepadPolling = () => {
    const poll = () => { gamepadFrame = requestAnimationFrame(poll) }
    poll()
  }

  onMounted(async () => {
    await detect()
    window.addEventListener('gamepadconnected', onGamepadConnected)
    window.addEventListener('gamepaddisconnected', onGamepadDisconnected)
    if ('getGamepads' in navigator) startGamepadPolling()
  })
  onBeforeUnmount(() => {
    if (orientationHandler) window.removeEventListener('deviceorientation', orientationHandler)
    nativeMotionListener?.remove?.()
    window.removeEventListener('gamepadconnected', onGamepadConnected)
    window.removeEventListener('gamepaddisconnected', onGamepadDisconnected)
    cancelAnimationFrame(gamepadFrame)
  })

  const capabilities = { notifications, storage, motion, haptics, microphone, gamepad }
  return { capabilities, notifications, storage, motion, haptics, microphone, gamepad, motionIntensity, detect, simulate, requestMotion, pulse, toast }
})
