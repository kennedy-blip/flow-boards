<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Teleport } from 'vue'
import { useSpringPhysics } from '../composables/useSpringPhysics.js'

const props = defineProps({ modelValue: Boolean, title: String, subtitle: String, size: { type: String, default: 'medium' }, side: Boolean })
const emit = defineEmits(['update:modelValue', 'close'])
const visible = ref(false)
const scale = useSpringPhysics({ stiffness: 380, damping: 38, mass: 1, initial: 0.94 })
const translate = useSpringPhysics({ stiffness: 380, damping: 38, mass: 1, initial: props.side ? 40 : 0 })
const opacity = useSpringPhysics({ stiffness: 260, damping: 30, initial: 0 })
const close = () => emit('update:modelValue', false); emit('close')

watch(() => props.modelValue, async (open) => {
  if (open) {
    visible.value = true
    document.body.classList.add('modal-open')
    await nextTick()
    scale.setTarget(1); translate.setTarget(0); opacity.setTarget(1)
  } else if (visible.value) {
    scale.setTarget(0.94); translate.setTarget(props.side ? 40 : 0); opacity.setTarget(0)
    document.body.classList.remove('modal-open')
    setTimeout(() => { visible.value = false }, 240)
  }
}, { immediate: true })

const onKey = (event) => { if (event.key === 'Escape') close() }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey); document.body.classList.remove('modal-open') })
const style = computed(() => ({ opacity: opacity.value, transform: props.side ? `translateX(${translate.value}px)` : `scale(${scale.value})` }))
</script>

<template>
  <Teleport to="body">
    <transition name="fade">
      <div v-if="visible" class="modal-layer" :class="{ side }" @mousedown.self="close">
        <div class="depth-backdrop" />
        <section class="depth-modal glass-panel" :class="[size, { side }]" :style="style" role="dialog" aria-modal="true" :aria-label="title">
          <header class="modal-header">
            <div><h2>{{ title }}</h2><p v-if="subtitle">{{ subtitle }}</p></div>
            <button class="icon-button" @click="close" aria-label="Close">✕</button>
          </header>
          <div class="modal-body"><slot /></div>
        </section>
      </div>
    </transition>
  </Teleport>
</template>
