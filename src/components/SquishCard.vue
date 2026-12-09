<script setup>
import { useSpringPhysics } from '../composables/useSpringPhysics.js'
const props = defineProps({ as: { type: String, default: 'div' } })
const scale = useSpringPhysics({ stiffness: 320, damping: 24, initial: 1 })
const hover = () => scale.setTarget(1.015)
const leave = () => scale.setTarget(1)
const press = () => scale.setTarget(0.96)
const release = () => scale.setTarget(1)
</script>

<template>
  <component :is="props.as" :style="{ transform: `scale(${scale.value})` }" @pointerenter="hover" @pointerleave="leave" @pointerdown="press" @pointerup="release">
    <slot />
  </component>
</template>
