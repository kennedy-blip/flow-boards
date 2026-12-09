<script setup>
import { computed } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useBoardStore } from '../stores/board.js'
import { useSettingsStore } from '../stores/settings.js'
import { formatFocusTime } from '../engines/focusTimer.js'
const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'start', 'open-card'])
const board = useBoardStore()
const settings = useSettingsStore()
const queue = computed(() => board.boardCards.filter((card) => !card.completed).sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')).slice(0, 8))
const todayMinutes = computed(() => board.focusSessions.filter((session) => session.createdAt?.slice(0, 10) === new Date().toISOString().slice(0, 10)).reduce((sum, session) => sum + Number(session.minutes ?? 0), 0))
const streak = computed(() => {
  const days = new Set(board.focusSessions.map((session) => session.createdAt?.slice(0, 10)).filter(Boolean))
  let count = 0; const cursor = new Date()
  if (!days.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1)
  while (days.has(cursor.toISOString().slice(0, 10))) { count += 1; cursor.setDate(cursor.getDate() - 1) }
  return count
})
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Do-Mode" eyebrow="One card · one focused block">
    <div class="focus-hero"><div class="focus-hero-orb"><span>◷</span></div><div><h3>Make space for deep work.</h3><p>Pick a card, start the timer, and let everything else recede.</p></div></div>
    <div class="focus-stats"><div><strong>{{ todayMinutes }}m</strong><span>Focused today</span></div><div><strong>{{ streak }}</strong><span>Day streak</span></div><div><strong>{{ settings.settings.workMinutes }}/{{ settings.settings.breakMinutes }}</strong><span>Work / break</span></div></div>
    <h3 class="drawer-section-title">Today’s focus queue</h3>
    <div class="focus-queue"><button v-for="card in queue" :key="card.id" @click="emit('start', card.id)"><span class="queue-play">▶</span><span><strong>{{ card.title }}</strong><small>{{ card.dueDate ? `Due ${card.dueDate}` : 'No due date' }} · {{ card.estimateHours ?? 1 }}h estimate</small></span><span class="queue-arrow">→</span></button></div>
    <h3 class="drawer-section-title">Recent sessions</h3>
    <div v-if="!board.focusSessions.length" class="empty-note">Your completed focus sessions and card time logs will appear here.</div><div v-for="session in board.focusSessions.slice(0, 8)" :key="session.id" class="focus-session"><span>✓</span><div><strong>{{ board.cards.find((card) => card.id === session.cardId)?.title ?? 'Focus session' }}</strong><small>{{ new Date(session.createdAt).toLocaleString() }}</small></div><b>{{ session.minutes }}m</b></div>
  </DrawerShell>
</template>
