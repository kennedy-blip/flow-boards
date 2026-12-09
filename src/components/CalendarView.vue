<script setup>
import { computed, ref } from 'vue'
import * as calendarEngine from '../engines/calendarEngine.js'
const props = defineProps({ cards: Array, members: Array, labels: Array })
const emit = defineEmits(['open-card', 'update-card', 'create-card', 'export-ics'])
const mode = ref('month')
const cursor = ref(new Date())
const dragging = ref(null)
const today = calendarEngine.dateKey(new Date())
const days = computed(() => mode.value === 'month' ? calendarEngine.monthMatrix(cursor.value, 1) : calendarEngine.weekDays(cursor.value, 1))
const byDate = computed(() => calendarEngine.cardsByDate(props.cards))
const title = computed(() => cursor.value.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }))
const move = (amount) => { cursor.value = mode.value === 'month' ? calendarEngine.shiftMonth(cursor.value, amount) : calendarEngine.shiftWeek(cursor.value, amount) }
const drop = (event, key) => { event.preventDefault(); const id = dragging.value ?? event.dataTransfer.getData('text/card-id'); if (id) emit('update-card', id, { dueDate: key }); dragging.value = null }
const labelColor = (name) => props.labels.find((label) => label.name === name)?.color ?? '#999'
</script>

<template>
  <div class="calendar-view">
    <div class="view-controls"><div class="segmented-control"><button :class="{ active: mode === 'month' }" @click="mode = 'month'">Month</button><button :class="{ active: mode === 'week' }" @click="mode = 'week'">Week</button></div><div class="calendar-nav"><button class="icon-button" @click="move(-1)">‹</button><strong>{{ title }}</strong><button class="icon-button" @click="move(1)">›</button><button class="secondary-button compact" @click="cursor = new Date()">Today</button></div><button class="secondary-button compact" @click="emit('export-ics')">↓ Export ICS</button></div>
    <div class="calendar-grid" :class="mode">
      <div v-for="day in ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']" :key="day" class="calendar-weekday">{{ day }}</div>
      <div v-for="day in days" :key="day.key" class="calendar-day" :class="{ muted: !day.inMonth, today: day.key === today }" @dragover.prevent @drop="drop($event, day.key)">
        <div class="calendar-day-number"><span>{{ day.day }}</span><button @click="emit('create-card', { dueDate: day.key })" title="Add card on this date">＋</button></div>
        <button v-for="card in byDate.get(day.key) || []" :key="card.id" class="calendar-card" :style="{ '--card-color': labelColor(card.labels?.[0]) }" draggable="true" @dragstart="dragging = card.id; $event.dataTransfer.setData('text/card-id', card.id)" @dragend="dragging = null" @click="emit('open-card', card.id)"><span>{{ card.title }}</span><small v-if="card.members?.length">{{ card.members.length }} assignee{{ card.members.length > 1 ? 's' : '' }}</small></button>
      </div>
    </div>
  </div>
</template>
