<script setup>
import { useSpringPhysics } from '../composables/useSpringPhysics.js'

const props = defineProps({ label: String, icon: String, active: Boolean, shortcut: String, badge: Number })
const emit = defineEmits(['click'])
const scale = useSpringPhysics({ stiffness: 220, damping: 17, initial: 1 })
const offset = useSpringPhysics({ stiffness: 170, damping: 14, initial: 0 })
const press = () => { scale.setTarget(0.9); offset.impulse(-3) }
const release = () => scale.setTarget(1)
const paths = {
  board: 'M4 4h6v16H4zM14 4h6v10h-6z',
  views: 'M4 5h16v4H4zM4 11h10v9H4zM18 11h2v9h-2z',
  automation: 'M13 2 4 14h7l-1 8 10-13h-7z',
  planning: 'M4 19V9m5 10V5m5 14v-7m5 7V3',
  focus: 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 4a9 9 0 0 0-.1-1l2-1.6-2-3.4-2.4 1A9 9 0 0 0 16 5l-.4-2.5h-4L11 5a9 9 0 0 0-2.5 1l-2.4-1-2 3.4 2 1.6a9 9 0 0 0 0 2l-2 1.6 2 3.4 2.4-1A9 9 0 0 0 11 19l.4 2.5h4L16 19a9 9 0 0 0 2.5-1l2.4 1 2-3.4-2-1.6c.1-.3.1-.7.1-1z'
}
</script>

<template>
  <button class="module-orb" :class="{ active }" :style="{ transform: `translateY(${offset.value}px) scale(${scale.value})` }" @pointerdown="press" @pointerup="release" @pointerleave="release" @click="emit('click')" :aria-label="label">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path :d="paths[icon] || paths.board" /></svg>
    <span>{{ label }}</span>
    <kbd v-if="shortcut">{{ shortcut }}</kbd>
    <span v-if="badge" class="orb-badge">{{ badge }}</span>
  </button>
</template>
