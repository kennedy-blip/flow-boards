<script setup>
import { watch } from 'vue'
const props = defineProps({ active: Boolean })
watch(() => props.active, (active) => document.body.classList.toggle('phone-preview-active', active), { immediate: true })
</script>

<template>
  <div class="phone-frame-wrapper" :class="{ active }">
    <div class="phone-frame-content">
      <slot />
      <span v-if="active" class="phone-notch" aria-hidden="true" />
    </div>
  </div>
</template>
