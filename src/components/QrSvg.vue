<script setup>
import { computed } from 'vue'
import { qrToSvgPath } from '../engines/qrEncoder.js'
const props = defineProps({ value: String, size: { type: Number, default: 220 } })
const qr = computed(() => {
  try { return qrToSvgPath(props.value) } catch { return null }
})
</script>

<template>
  <svg v-if="qr" class="qr-svg" :viewBox="`0 0 ${qr.size} ${qr.size}`" :width="size" :height="size" role="img" aria-label="QR code for board sharing">
    <rect width="100%" height="100%" fill="white" /><path :d="qr.path" fill="#111222" shape-rendering="crispEdges" />
  </svg>
  <div v-else class="qr-fallback" :style="{ width: `${size}px`, height: `${size}px` }" role="img" aria-label="QR capacity exceeded; copy the invite link instead">
    <strong>QR capacity exceeded</strong><span>Copy the invite link or share code for this board.</span>
  </div>
</template>
