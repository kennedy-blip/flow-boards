<script setup>
import { computed } from 'vue'
const props = defineProps({ data: Object })
const emit = defineEmits(['rebalance'])
const maxRatio = computed(() => Math.max(1, ...(props.data?.rows ?? []).flatMap((row) => row.cells.map((cell) => Number.isFinite(cell.ratio) ? cell.ratio : 2))))
const color = (ratio) => {
  const value = Math.min(1, Math.max(0, ratio / maxRatio.value))
  if (value < 0.5) return `rgba(89, 223, 189, ${0.12 + value * 0.55})`
  if (value < 0.8) return `rgba(255, 196, 107, ${0.14 + (value - 0.5) * 0.8})`
  return `rgba(255, 113, 141, ${0.18 + (value - 0.8) * 1.2})`
}
</script>

<template>
  <div v-if="data" class="workload-heatmap">
    <div class="heatmap-summary"><div><strong>{{ data.moves.length }}</strong><span>proposed moves</span></div><div><strong>{{ data.originalVariance.toFixed(1) }} → {{ data.variance.toFixed(1) }}</strong><span>load variance</span></div><button class="primary-button compact" :disabled="!data.moves.length" @click="emit('rebalance', data)">✦ Rebalance team</button></div>
    <div class="heatmap-scroll"><div class="heatmap-grid" :style="{ '--days': data.days.length }"><div class="heatmap-corner">Member</div><div v-for="day in data.days" :key="day" class="heatmap-day">{{ new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow', day: 'numeric' }) }}</div><template v-for="row in data.rows" :key="row.member.id"><div class="heatmap-member"><span class="avatar small" :style="{ '--avatar': row.member.color || '#9b8cff' }">{{ row.member.initials || row.member.name.slice(0, 2).toUpperCase() }}</span><span><strong>{{ row.member.name }}</strong><small>{{ row.cells.reduce((sum, cell) => sum + cell.load, 0).toFixed(1) }}h / {{ (row.member.capacityPerDay * data.days.length).toFixed(0) }}h</small></span></div><button v-for="cell in row.cells" :key="cell.date" class="heatmap-cell" :class="{ over: cell.ratio > 1 }" :style="{ background: color(cell.ratio) }" :title="`${row.member.name} · ${cell.date}: ${cell.load.toFixed(1)}h of ${cell.capacity}h`"><span v-if="cell.load">{{ cell.load.toFixed(0) }}</span></button></template></div></div>
    <div class="heatmap-legend"><span>Light load</span><i /><i /><i /><i /><span>Over capacity</span></div>
  </div>
</template>
