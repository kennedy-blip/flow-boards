<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useSpringPhysics } from '../composables/useSpringPhysics.js'
import CardItem from './CardItem.vue'
import ListColumn from './ListColumn.vue'

const props = defineProps({
  board: Object, lists: Array, cards: Array, members: Array, labels: Array,
  selectedIds: Array, filter: Object, cardTemplates: Array
})
const emit = defineEmits(['move-card', 'move-list', 'complete-card', 'add-card', 'apply-template', 'add-list', 'update-list', 'archive-list', 'open-card', 'select-card'])
const boardElement = ref(null)
const drag = reactive({ active: false, settling: false, card: null, cardId: null, x: 0, y: 0, offsetX: 0, offsetY: 0, width: 0, targetListId: null, afterId: null })
let pending = null
const settleX = useSpringPhysics({ stiffness: 300, damping: 26, initial: 0 })
const settleY = useSpringPhysics({ stiffness: 300, damping: 26, initial: 0 })
let rested = 0
settleX.onRest(() => { rested += 1; if (rested >= 2) finishSettle() })
settleY.onRest(() => { rested += 1; if (rested >= 2) finishSettle() })

const visibleCards = computed(() => {
  const query = String(props.filter?.query ?? '').toLowerCase().trim()
  return props.cards.filter((card) => {
    if (query && !`${card.title} ${card.description}`.toLowerCase().includes(query)) return false
    if (props.filter?.member && !(card.members ?? []).includes(props.filter.member)) return false
    if (props.filter?.label && !(card.labels ?? []).includes(props.filter.label)) return false
    if (props.filter?.priority && card.priority !== props.filter.priority) return false
    if (props.filter?.assignee === 'unassigned' && card.members?.length) return false
    if (props.filter?.due === 'overdue' && (!card.dueDate || new Date(card.dueDate) >= new Date(new Date().toDateString()))) return false
    return true
  })
})
const cardsFor = (listId) => visibleCards.value.filter((card) => card.listId === listId)

const dropList = (event, targetListId) => {
  const sourceId = event.dataTransfer.getData('text/list-id')
  if (!sourceId || sourceId === targetListId) return
  const targetIndex = props.lists.findIndex((list) => list.id === targetListId)
  emit('move-list', sourceId, targetIndex > 0 ? props.lists[targetIndex - 1].id : null)
}
const pointerDown = (event, card) => {
  if (event.button !== 0 || event.target.closest('button')) return
  const rect = event.currentTarget.getBoundingClientRect()
  pending = { event, card, rect, startX: event.clientX, startY: event.clientY, pointerId: event.pointerId }
}

const locateTarget = (x, y) => {
  const element = document.elementFromPoint(x, y)
  const list = element?.closest('[data-list-id]')
  if (!list) return null
  const listId = list.dataset.listId
  const items = [...list.querySelectorAll('.flow-card:not(.dragging)')]
  let afterId = null
  for (const item of items) {
    const rect = item.getBoundingClientRect()
    if (y < rect.top + rect.height / 2) { afterId = item.dataset.cardId ?? null; break }
    afterId = item.dataset.cardId ?? null
  }
  return { listId, afterId, element: list }
}

const pointerMove = (event) => {
  if (!pending || event.pointerId !== pending.pointerId) return
  const dx = event.clientX - pending.startX
  const dy = event.clientY - pending.startY
  if (pending.event.pointerType === 'touch' && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) { pending.swipe = true; return }
  const distance = Math.hypot(dx, dy)
  const threshold = pending.event.pointerType === 'touch' ? 12 : 6
  if (!drag.active && distance < threshold) return
  if (pending.swipe) return
  if (!drag.active) {
    drag.active = true
    drag.card = pending.card
    drag.cardId = pending.card.id
    drag.offsetX = pending.startX - pending.rect.left
    drag.offsetY = pending.startY - pending.rect.top
    drag.width = pending.rect.width
    document.body.classList.add('is-dragging')
  }
  drag.x = event.clientX - drag.offsetX
  drag.y = event.clientY - drag.offsetY
  const target = locateTarget(event.clientX, event.clientY)
  drag.targetListId = target?.listId ?? null
  drag.afterId = target?.afterId ?? null
  if (boardElement.value) {
    const rect = boardElement.value.getBoundingClientRect()
    if (event.clientX < rect.left + 70) boardElement.value.scrollLeft -= 14
    if (event.clientX > rect.right - 70) boardElement.value.scrollLeft += 14
  }
}

function finishSettle() {
  drag.active = false; drag.settling = false; drag.card = null; drag.cardId = null
  document.body.classList.remove('is-dragging')
}

const pointerUp = (event) => {
  if (!pending || event.pointerId !== pending.pointerId) return
  if (pending.swipe) { emit('complete-card', pending.card.id); pending = null; return }
  if (drag.active) {
    const target = locateTarget(event.clientX, event.clientY)
    if (target) {
      const cardId = drag.cardId
      const toListId = target.listId
      const afterId = target.afterId
      const anchor = target.element.querySelector(`[data-card-id="${CSS.escape(afterId || '')}"]`)
      const rect = anchor?.getBoundingClientRect() ?? target.element.getBoundingClientRect()
      rested = 0
      drag.settling = true
      settleX.setTarget(rect.left + 16)
      settleY.setTarget(anchor ? rect.bottom + 8 : rect.top + 80)
      emit('move-card', cardId, toListId, afterId)
      setTimeout(() => { if (drag.settling) finishSettle() }, 500)
    } else finishSettle()
  }
  pending = null
}

onMounted(() => { window.addEventListener('pointermove', pointerMove); window.addEventListener('pointerup', pointerUp); window.addEventListener('pointercancel', pointerUp) })
onBeforeUnmount(() => { window.removeEventListener('pointermove', pointerMove); window.removeEventListener('pointerup', pointerUp); window.removeEventListener('pointercancel', pointerUp); document.body.classList.remove('is-dragging') })
</script>

<template>
  <div ref="boardElement" class="board-canvas">
    <ListColumn v-for="list in lists" :key="list.id" :list="list" :cards="cardsFor(list.id)" :members="members" :labels="labels" :selected-ids="selectedIds" :drag-target="drag.active && drag.targetListId === list.id" :card-templates="cardTemplates" @add-card="(listId, title) => emit('add-card', listId, { title })" @update-list="(id, patch) => emit('update-list', id, patch)" @archive-list="(id) => emit('archive-list', id)" @drop-list="dropList">
      <CardItem v-for="card in cardsFor(list.id)" :key="card.id" :card="card" :members="members" :labels="labels" :data-card-id="card.id" :selected="selectedIds.includes(card.id)" :dimmed="Boolean(filter.query || filter.member || filter.label || filter.priority || filter.due || filter.assignee)" :dragging="drag.active && drag.cardId === card.id" @open="(id) => emit('open-card', id)" @pointerdown="pointerDown" @select="(id) => emit('select-card', id)" />
    </ListColumn>
    <button class="add-list-column" @click="emit('add-list')"><span>＋</span><strong>Add another list</strong><small>Make space for the next step</small></button>
    <div v-if="drag.active" class="drag-ghost" :class="{ settling }" :style="drag.settling ? { transform: `translate(${settleX.value}px, ${settleY.value}px)`, width: `${drag.width}px` } : { transform: `translate(${drag.x}px, ${drag.y}px) rotate(1.4deg)`, width: `${drag.width}px` }">
      <CardItem :card="drag.card" :members="members" :labels="labels" />
    </div>
  </div>
</template>
