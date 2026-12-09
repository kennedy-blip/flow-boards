<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Teleport } from 'vue'
import { useSpringPhysics } from '../composables/useSpringPhysics.js'

const props = defineProps({ modelValue: Boolean, title: String, eyebrow: String, width: { type: String, default: '420px' } })
const emit = defineEmits(['update:modelValue', 'close'])
const visible = ref(false)
const x = useSpringPhysics({ stiffness: 380, damping: 38, initial: 60 })
const opacity = useSpringPhysics({ stiffness: 300, damping: 32, initial: 0 })
const close = () => { emit('update:modelValue', false); emit('close') }
watch(() => props.modelValue, async (open) => {
  if (open) { visible.value = true; document.body.classList.add('drawer-open'); await nextTick(); x.setTarget(0); opacity.setTarget(1) }
  else if (visible.value) { x.setTarget(60); opacity.setTarget(0); document.body.classList.remove('drawer-open'); setTimeout(() => { visible.value = false }, 220) }
}, { immediate: true })
const onKey = (event) => { if (event.key === 'Escape') close() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); document.body.classList.remove('drawer-open') })
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="visible" class="drawer-layer" @mousedown.self="close">
        <div class="drawer-backdrop" />
        <aside class="drawer-panel glass-panel" :style="{ width, transform: `translateX(${x.value}px)`, opacity: opacity.value }" role="dialog" aria-modal="true" :aria-label="title">
          <header class="drawer-header"><div><span v-if="eyebrow" class="eyebrow">{{ eyebrow }}</span><h2>{{ title }}</h2></div><button class="icon-button" @click="close" aria-label="Close drawer">✕</button></header>
          <div class="drawer-content"><slot /></div>
        </aside>
      </div>
    </transition>
  </Teleport>
</template>
