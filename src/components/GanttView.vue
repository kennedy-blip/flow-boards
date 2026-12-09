<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { buildGantt, dateFromIndex, dayIndex, dependencyPath, ganttPosition, isoDate, rescheduleTask, toDay } from '../engines/ganttEngine.js'
import CriticalPathOverlay from './CriticalPathOverlay.vue'

const props = defineProps({ cards: Array, members: Array, labels: Array })
const emit = defineEmits(['update-card', 'open-card', 'open-planning'])
const zoom = ref('week')
const origin = ref(toDay(new Date()))
const gantt = computed(() => buildGantt(props.cards, { origin: origin.value }))
const dayWidth = computed(() => ({ day: 38, week: 22, month: 9 }[zoom.value]))
const todayIndex = computed(() => dayIndex(new Date(), origin.value))
const relink = ref(false)
const relinkSource = ref(null)
const drag = ref(null)
const svg = ref(null)
const rowHeight = 42
const headerHeight = 54
const chartHeight = computed(() => gantt.value.tasks.length * rowHeight + 20)
const labelWidth = 210
const chartWidth = computed(() => labelWidth + gantt.value.totalDays * dayWidth.value)
const ticks = computed(() => Array.from({ length: gantt.value.totalDays + 1 }, (_, index) => {
  const date = dateFromIndex(gantt.value.min + index, origin.value)
  const show = zoom.value === 'day' || zoom.value === 'week' && date.getUTCDay() === 1 || zoom.value === 'month' && date.getUTCDate() === 1
  return { index, date, show, label: zoom.value === 'month' ? date.toLocaleDateString(undefined, { month: 'short' }) : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) }
}))
const taskPosition = (task) => ganttPosition(task, dayWidth.value, todayIndex.value, gantt.value.min, labelWidth)
const positions = computed(() => Object.fromEntries(gantt.value.tasks.map((task) => [task.id, taskPosition(task)])))
const links = computed(() => gantt.value.tasks.flatMap((task) => (task.dependencies ?? []).map((dependency) => {
  const fromId = typeof dependency === 'string' ? dependency : dependency.id
  const from = gantt.value.tasks.find((item) => item.id === fromId)
  if (!from || !positions.value[from.id] || !positions.value[task.id]) return []
  const fromIndex = gantt.value.tasks.findIndex((item) => item.id === from.id)
  const toIndex = gantt.value.tasks.findIndex((item) => item.id === task.id)
  return [{ id: `${from.id}-${task.id}`, d: dependencyPath(positions.value[from.id], positions.value[task.id], headerHeight + fromIndex * rowHeight + rowHeight / 2, headerHeight + toIndex * rowHeight + rowHeight / 2), critical: gantt.value.criticalIds.has(from.id) && gantt.value.criticalIds.has(task.id) }]
})))
const labelColor = (name) => props.labels.find((label) => label.name === name)?.color ?? '#999'

const pointerDown = (event, task, mode) => {
  if (relink.value) {
    event.stopPropagation()
    if (!relinkSource.value) { relinkSource.value = task.id; return }
    if (relinkSource.value !== task.id) emit('update-card', task.id, { dependencies: [...new Set([...(task.card.dependencies ?? []), relinkSource.value])] })
    relinkSource.value = null; relink.value = false; return
  }
  if (event.button !== 0) return
  const rect = event.currentTarget.getBoundingClientRect()
  drag.value = { task, mode, startX: event.clientX, startIndex: task.startIndex, duration: task.duration, rect, moved: false }
  window.addEventListener('pointermove', pointerMove)
  window.addEventListener('pointerup', pointerUp, { once: true })
}
const pointerMove = (event) => {
  if (!drag.value) return
  const delta = Math.round((event.clientX - drag.value.startX) / dayWidth.value)
  if (Math.abs(delta) > 0) drag.value.moved = true
  drag.value.previewIndex = drag.value.startIndex + delta
  drag.value.previewDuration = drag.value.mode === 'resize' ? Math.max(1, drag.value.duration + delta) : drag.value.duration
}
const pointerUp = () => {
  window.removeEventListener('pointermove', pointerMove)
  if (!drag.value) return
  if (drag.value.moved) {
    const task = drag.value.task
    const startIndex = drag.value.mode === 'resize' ? task.startIndex : drag.value.previewIndex
    const duration = drag.value.mode === 'resize' ? drag.value.previewDuration : task.duration
    emit('update-card', task.id, rescheduleTask(task.card, startIndex, origin.value, duration))
  } else if (drag.value.mode === 'move') emit('open-card', task.id)
  drag.value = null
}
const setBaseline = () => { for (const task of gantt.value.tasks) emit('update-card', task.id, { baselineStart: isoDate(dateFromIndex(task.startIndex, origin.value)), baselineEnd: isoDate(dateFromIndex(task.endIndex, origin.value)) }) }
const exportCsv = () => {
  const rows = [['Task', 'Start', 'Finish', 'Duration', 'Float', 'Critical'], ...gantt.value.tasks.map((task) => [task.title, isoDate(dateFromIndex(task.startIndex, origin.value)), isoDate(dateFromIndex(task.endIndex, origin.value)), task.duration, gantt.value.cpm.taskMap?.[task.id]?.float ?? '', gantt.value.criticalIds.has(task.id)])]
  const blob = new Blob([rows.map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n')], { type: 'text/csv' })
  const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'flow-boards-timeline.csv'; anchor.click(); URL.revokeObjectURL(url)
}
onMounted(() => window.addEventListener('pointerup', pointerUp))
onBeforeUnmount(() => { window.removeEventListener('pointermove', pointerMove); window.removeEventListener('pointerup', pointerUp) })
</script>

<template>
  <div class="gantt-view">
    <CriticalPathOverlay :result="gantt.cpm" @open-planning="emit('open-planning')" />
    <div class="view-controls"><div class="segmented-control"><button v-for="item in ['day', 'week', 'month']" :key="item" :class="{ active: zoom === item }" @click="zoom = item">{{ item[0].toUpperCase() + item.slice(1) }}</button></div><button class="secondary-button compact" :class="{ active: relink }" @click="relink = !relink; relinkSource = null">{{ relink ? relinkSource ? 'Now click a successor' : 'Click a predecessor' : '⌁ Link dependencies' }}</button><button class="text-button" @click="setBaseline">Set baseline</button><button class="text-button" @click="exportCsv">Export CSV</button></div>
    <div ref="svg" class="gantt-scroll">
      <svg class="gantt-svg" :width="Math.max(chartWidth, 800)" :height="chartHeight + headerHeight" role="img" aria-label="Project timeline with dependency links and critical path">
        <defs><linearGradient id="criticalBar" x1="0" x2="1"><stop stop-color="#ffb85c" /><stop offset="1" stop-color="#ff7a59" /></linearGradient><filter id="barGlow"><feGaussianBlur stdDeviation="3" result="blur" /><feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge></filter></defs>
        <rect x="0" y="0" :width="Math.max(chartWidth, 800)" :height="headerHeight" fill="var(--surface)" />
        <g v-for="tick in ticks" :key="tick.index"><line :x1="labelWidth + tick.index * dayWidth" :y1="headerHeight" :x2="labelWidth + tick.index * dayWidth" :y2="chartHeight + headerHeight" :stroke="tick.index % 7 === 0 ? 'var(--border-strong)' : 'var(--border)'" stroke-width="1" /><text v-if="tick.show" :x="labelWidth + tick.index * dayWidth + 4" y="22" fill="var(--muted)" font-size="9">{{ tick.label }}</text></g>
        <line :x1="labelWidth + (todayIndex - gantt.min) * dayWidth" :y1="0" :x2="labelWidth + (todayIndex - gantt.min) * dayWidth" :y2="chartHeight + headerHeight" stroke="var(--rose)" stroke-width="1.5" stroke-dasharray="4 4" /><text :x="labelWidth + (todayIndex - gantt.min) * dayWidth + 5" y="42" fill="var(--rose)" font-size="8">TODAY</text>
        <g v-for="(link, index) in links" :key="link.id"><path :d="link.d" fill="none" :stroke="link.critical ? 'var(--amber)' : 'var(--border-strong)'" :stroke-width="link.critical ? 1.8 : 1.2" :marker-end="`url(#${link.critical ? 'arrowCritical' : 'arrowNormal'})`" /></g>
        <defs><marker id="arrowNormal" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="var(--muted)" /></marker><marker id="arrowCritical" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto"><path d="M0 0L6 3L0 6" fill="var(--amber)" /></marker></defs>
        <g v-for="(task, index) in gantt.tasks" :key="task.id" :transform="`translate(0 ${headerHeight + index * rowHeight})`">
          <rect x="0" y="0" :width="Math.max(chartWidth, 800)" :height="rowHeight" :fill="index % 2 ? 'transparent' : 'rgba(255,255,255,.012)'" />
          <text x="10" y="17" fill="var(--text-soft)" font-size="10">{{ task.title }}</text>
          <text x="10" y="31" fill="var(--faint)" font-size="8">{{ task.card.members?.length || 0 }} assignees · {{ task.duration }}d{% if gantt.cpm.taskMap?.[task.id] %} · float {{ gantt.cpm.taskMap[task.id].float }}d{% endif %}</text>
          <g :transform="`translate(${drag?.task.id === task.id && drag.mode === 'move' ? labelWidth + (drag.previewIndex - gantt.min) * dayWidth + 8 : positions[task.id].left} 8)`" class="gantt-bar" :class="{ critical: gantt.criticalIds.has(task.id), selected: relinkSource === task.id }" @pointerdown="pointerDown($event, task, 'move')" @click.stop>
            <rect v-if="task.baselineStart != null" :x="(task.baselineStart - gantt.min) * dayWidth - positions[task.id].left" y="5" :width="Math.max(8, (task.baselineEnd - task.baselineStart + 1) * dayWidth - 10)" height="22" rx="6" fill="none" stroke="var(--faint)" stroke-dasharray="3 3" />
            <rect class="gantt-bar-body" :width="drag?.task.id === task.id ? Math.max(18, drag.previewDuration * dayWidth - 12) : positions[task.id].width" height="24" rx="7" :fill="gantt.criticalIds.has(task.id) ? 'url(#criticalBar)' : labelColor(task.card.labels?.[0])" :filter="gantt.criticalIds.has(task.id) ? 'url(#barGlow)' : ''" />
            <circle cx="10" cy="12" r="3" fill="rgba(255,255,255,.75)" /><text x="18" y="15" fill="#16121c" font-size="8" font-weight="700">{{ task.duration }}d</text>
            <rect class="gantt-resize" :x="(drag?.task.id === task.id ? Math.max(18, drag.previewDuration * dayWidth - 12) : positions[task.id].width) - 7" y="2" width="10" height="20" rx="4" fill="rgba(255,255,255,.24)" @pointerdown.stop="pointerDown($event, task, 'resize')" />
          </g>
        </g>
      </svg>
    </div>
  </div>
</template>
