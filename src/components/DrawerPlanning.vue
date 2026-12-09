<script setup>
import { computed, ref, watch } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useBoardStore } from '../stores/board.js'
import { useRoleStore } from '../stores/role.js'
import { computeCriticalPath } from '../engines/criticalPathMirror.js'
import { buildHeatmap, rebalanceWorkload } from '../engines/workloadMirror.js'
import { dashboardData } from '../engines/dashboards.js'
import WorkloadHeatmap from './WorkloadHeatmap.vue'

const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast', 'open-card'])
const board = useBoardStore()
const role = useRoleStore()
const tab = ref('critical')
const whatIf = ref({})
const proposal = ref(null)
const tasks = computed(() => board.boardCards.map((card) => ({ id: card.id, title: card.title, duration: whatIf.value[card.id] ?? Math.max(0.25, Number(card.estimateHours ?? (card.startDate && card.dueDate ? Math.max(1, (new Date(card.dueDate) - new Date(card.startDate)) / 86_400_000 + 1) : 1))), dependencies: card.dependencies ?? [] })))
const cpm = computed(() => computeCriticalPath(tasks.value))
const heatmap = computed(() => buildHeatmap({
  members: board.members.map((member) => ({ ...member, initials: member.initials ?? member.name.split(' ').map((part) => part[0]).join('').slice(0, 2), color: member.color ?? '#9b8cff' })),
  tasks: board.boardCards.map((card) => ({ id: card.id, title: card.title, assignee: card.members?.[0], estimateHours: card.estimateHours ?? 8, startDate: card.startDate ?? card.dueDate ?? new Date().toISOString().slice(0, 10), dueDate: card.dueDate ?? card.startDate ?? new Date().toISOString().slice(0, 10), float: cpm.value.taskMap?.[card.id]?.float ?? 0, isCritical: cpm.value.taskMap?.[card.id]?.isCritical ?? false, requiredSkills: (card.labels ?? []).filter((label) => board.members.some((member) => member.skills?.includes(label))) }))
}, { today: new Date().toISOString().slice(0, 10) }))
const dashboard = computed(() => dashboardData(board.currentBoard, board.lists, board.boardCards))
const preview = () => { if (!role.can('planning')) { emit('toast', 'Switch to Pro or Admin to use planning tools'); return } proposal.value = rebalanceWorkload({ members: heatmap.value.members, tasks: heatmap.value.tasks }, { today: new Date().toISOString().slice(0, 10) }); emit('toast', 'Rebalance preview ready — review the diff before applying') }
const accept = () => {
  if (!role.can('planning')) { emit('toast', 'Switch to Pro or Admin to apply a rebalance'); return }
  if (!proposal.value) return
  for (const move of proposal.value.moves) {
    const card = board.cards.find((item) => item.id === move.taskId)
    if (card) board.updateCard(card.id, { members: [move.to] })
  }
  emit('toast', `${proposal.value.moves.length} assignments rebalanced`)
  proposal.value = null
}
const reject = () => { proposal.value = null; emit('toast', 'Rebalance discarded — no assignments changed') }
const maxBurndown = computed(() => Math.max(1, ...dashboard.value.burndown.map((point) => point.remaining)))
const burnPath = computed(() => dashboard.value.burndown.map((point, index) => `${index ? 'L' : 'M'} ${index * (480 / Math.max(1, dashboard.value.burndown.length - 1))} ${120 - point.remaining / maxBurndown.value * 100}`).join(' '))
const idealPath = computed(() => dashboard.value.burndown.map((point, index) => `${index ? 'L' : 'M'} ${index * (480 / Math.max(1, dashboard.value.burndown.length - 1))} ${120 - point.ideal / maxBurndown.value * 100}`).join(' '))
watch(() => props.modelValue, (open) => { if (open) proposal.value = null })
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Planning studio" eyebrow="Critical path · workload · insight" width="680px">
    <div class="planning-tabs segmented-control"><button :class="{ active: tab === 'critical' }" @click="tab = 'critical'">Critical path</button><button :class="{ active: tab === 'workload' }" @click="tab = 'workload'">Workload</button><button :class="{ active: tab === 'dashboard' }" @click="tab = 'dashboard'">Dashboards</button></div>
    <div v-if="!role.can('planning')" class="permission-note">Planning tools are included in the Manager role preview. Switch to Pro or Admin in the header — always free.</div>

    <section v-if="tab === 'critical'" class="planning-section">
      <div class="planning-heading"><div><h3>Critical Path Method</h3><p>Forward and backward passes across every dependency. Change an estimate to preview the project finish.</p></div><div class="cpm-duration"><strong>{{ cpm.duration }}</strong><span>days</span></div></div>
      <div v-if="!cpm.valid" class="schedule-error">{{ cpm.error }}: {{ cpm.cycles.join(', ') }}</div>
      <div class="cpm-table-wrap"><table class="cpm-table"><thead><tr><th>Task</th><th>Duration</th><th>ES</th><th>EF</th><th>LS</th><th>LF</th><th>Float</th><th>What-if</th></tr></thead><tbody><tr v-for="task in cpm.tasks" :key="task.id" :class="{ critical: task.isCritical }"><td><button @click="emit('open-card', task.id)">{{ task.title }}</button><span v-if="task.isCritical">CRITICAL</span></td><td>{{ task.duration }}d</td><td>{{ task.ES }}</td><td>{{ task.EF }}</td><td>{{ task.LS }}</td><td>{{ task.LF }}</td><td>{{ task.float }}</td><td><input type="number" min="0.25" step="0.25" :value="whatIf[task.id] ?? task.duration" @input="whatIf[task.id] = Number($event.target.value)" /></td></tr></tbody></table></div>
      <div class="critical-chain"><span>ϟ</span><div><strong>Bottleneck chain</strong><p>{{ cpm.criticalPath.map((id) => cpm.taskMap[id]?.title).join(' → ') || 'No zero-float chain' }}</p></div></div>
    </section>

    <section v-else-if="tab === 'workload'" class="planning-section">
      <div class="planning-heading"><div><h3>Workload heatmap</h3><p>Daily capacity versus assigned effort. The optimizer respects skills and protects critical work.</p></div><button class="secondary-button compact" @click="preview">✦ Preview rebalance</button></div>
      <WorkloadHeatmap :data="heatmap" @rebalance="preview" />
      <div v-if="proposal" class="rebalance-diff"><div class="diff-head"><div><h3>Proposed rebalance</h3><p>Variance {{ proposal.originalVariance.toFixed(2) }} → <strong>{{ proposal.variance.toFixed(2) }}</strong> ({{ proposal.improvement.toFixed(2) }} improvement)</p></div><div><button class="text-button" @click="reject">Reject</button><button class="primary-button compact" @click="accept">Accept changes</button></div></div><div v-for="move in proposal.moves" :key="move.taskId" class="diff-row"><span>{{ move.title }}</span><span>{{ board.members.find((member) => member.id === move.from)?.name }} <b>→</b> {{ board.members.find((member) => member.id === move.to)?.name }}</span><small>{{ move.hours }}h · float {{ move.float }}d</small></div></div>
    </section>

    <section v-else class="planning-section">
      <div class="planning-heading"><div><h3>Live dashboards</h3><p>Every metric is computed from the current board — no snapshots or stale aggregates.</p></div></div>
      <div class="metric-grid"><div><strong>{{ dashboard.metrics.total }}</strong><span>Total cards</span></div><div><strong>{{ dashboard.metrics.completion }}%</strong><span>Complete</span></div><div><strong>{{ dashboard.throughput.total }}</strong><span>Done in 14 days</span></div><div><strong>{{ dashboard.cycleTime.averageHours.toFixed(1) }}h</strong><span>Avg. cycle time</span></div></div>
      <div class="dashboard-grid"><div class="chart-card"><h4>Burndown</h4><svg viewBox="0 0 480 140"><path d="M0 120H480M0 70H480M0 20H480" stroke="var(--border)" /><path :d="idealPath" fill="none" stroke="var(--faint)" stroke-dasharray="4 4" /><path :d="burnPath" fill="none" stroke="var(--accent)" stroke-width="2.5" /></svg><div class="chart-legend"><span><i class="actual" />Actual</span><span><i class="ideal" />Ideal</span></div></div><div class="chart-card"><h4>Cards by list</h4><div v-for="list in dashboard.byList" :key="list.id" class="horizontal-bar"><span>{{ list.title }}</span><div><i :style="{ width: `${list.count / Math.max(1, dashboard.metrics.total) * 100}%`, background: list.color }" /></div><strong>{{ list.count }}</strong></div></div></div>
      <div class="due-panel"><h4>Due this week <span>{{ dashboard.dueThisWeek.length }}</span></h4><button v-for="card in dashboard.dueThisWeek" :key="card.id" @click="emit('open-card', card.id)"><span>{{ card.title }}</span><small>{{ card.dueDate }}</small></button><div v-if="!dashboard.dueThisWeek.length" class="empty-note">Nothing due in the next seven days.</div></div>
    </section>
  </DrawerShell>
</template>
