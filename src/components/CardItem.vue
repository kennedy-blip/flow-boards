<script setup>
import { computed } from 'vue'
import { cardProgress } from '../engines/boardModel.js'

const props = defineProps({
  card: Object, members: Array, labels: Array, selected: Boolean, dimmed: Boolean, dragging: Boolean
})
const emit = defineEmits(['open', 'pointerdown', 'select'])
const progress = computed(() => cardProgress(props.card))
const cardMembers = computed(() => (props.card.members ?? []).map((id) => props.members.find((member) => member.id === id)).filter(Boolean))
const cardLabels = computed(() => (props.card.labels ?? []).map((name) => props.labels.find((label) => label.name === name) ?? { name, color: '#9e8cff' }))
const due = computed(() => {
  if (!props.card.dueDate) return null
  const date = new Date(`${props.card.dueDate.slice(0, 10)}T12:00:00`)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const days = Math.ceil((date - today) / 86_400_000)
  return { label: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), overdue: days < 0 && !props.card.completed, soon: days >= 0 && days <= 2 }
})
const open = () => { if (!document.body.classList.contains('is-dragging')) emit('open', props.card.id) }
</script>

<template>
  <article class="flow-card" :class="{ selected, dimmed, dragging, complete: card.completed }" @click="open" @pointerdown="emit('pointerdown', $event, card)" tabindex="0" @keydown.enter="emit('open', card.id)" :aria-label="`Open card ${card.title}`">
    <div v-if="card.cover" class="card-cover" :class="card.cover.value || 'violet'" :style="card.cover.type === 'image' ? { backgroundImage: `url(${JSON.stringify(card.cover.value)})` } : {}">
      <span class="cover-orb" />
    </div>
    <div class="card-topline">
      <div class="label-stack">
        <span v-for="label in cardLabels" :key="label.name" class="label-chip" :style="{ '--label': label.color }">{{ label.name }}</span>
      </div>
      <button class="card-select" :class="{ checked: selected }" @click.stop="emit('select', card.id)" :aria-label="selected ? 'Deselect card' : 'Select card'">
        {{ selected ? '✓' : '' }}
      </button>
    </div>
    <h3>{{ card.title }}</h3>
    <p v-if="card.description" class="card-description">{{ card.description }}</p>
    <div class="card-meta">
      <span v-if="due" class="due-badge" :class="{ overdue: due.overdue, soon: due.soon }">
        <svg viewBox="0 0 16 16"><rect x="2.5" y="3.5" width="11" height="10" rx="2" /><path d="M5 2v3M11 2v3M2.5 7h11" /></svg>{{ due.label }}
      </span>
      <span v-if="card.estimateHours" class="estimate-badge">{{ card.estimateHours }}h</span>
      <span v-if="card.comments?.length" class="meta-count">💬 {{ card.comments.length }}</span>
      <span v-if="card.attachments?.length" class="meta-count">⌁ {{ card.attachments.length }}</span>
      <span class="meta-spacer" />
      <div v-if="card.checklist?.length" class="progress-ring" :style="{ '--progress': `${progress * 3.6}deg` }" :title="`${progress}% checklist complete`"><span>{{ progress }}</span></div>
      <div v-if="cardMembers.length" class="avatar-stack">
        <span v-for="member in cardMembers" :key="member.id" class="avatar" :style="{ '--avatar': member.color }" :title="member.name">{{ member.initials }}</span>
      </div>
    </div>
  </article>
</template>
