<script setup>
import { computed, ref } from 'vue'
const props = defineProps({ cards: Array, lists: Array, members: Array, labels: Array })
const emit = defineEmits(['open-card', 'update-card', 'move-card'])
const group = ref('list')
const sort = ref('manual')
const editing = ref(null)
const title = ref('')
const groups = computed(() => {
  const source = [...props.cards]
  if (sort.value === 'due') source.sort((a, b) => (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'))
  if (sort.value === 'priority') source.sort((a, b) => ['urgent', 'high', 'medium', 'low'].indexOf(a.priority) - ['urgent', 'high', 'medium', 'low'].indexOf(b.priority))
  if (sort.value === 'title') source.sort((a, b) => a.title.localeCompare(b.title))
  if (group.value === 'list') return props.lists.map((list) => ({ id: list.id, title: list.title, cards: source.filter((card) => card.listId === list.id) }))
  if (group.value === 'assignee') return [{ id: 'unassigned', title: 'Unassigned', cards: source.filter((card) => !card.members?.length) }, ...props.members.map((member) => ({ id: member.id, title: member.name, cards: source.filter((card) => card.members?.includes(member.id)) }))]
  if (group.value === 'label') return [{ id: 'unlabeled', title: 'No label', cards: source.filter((card) => !card.labels?.length) }, ...props.labels.map((label) => ({ id: label.name, title: `#${label.name}`, cards: source.filter((card) => card.labels?.includes(label.name)) }))]
  return [{ id: 'all', title: 'All cards', cards: source }]
})
const memberName = (id) => props.members.find((member) => member.id === id)?.name ?? 'Unassigned'
const startEdit = (card) => { editing.value = card.id; title.value = card.title }
const save = (card) => { if (title.value.trim()) emit('update-card', card.id, { title: title.value.trim() }); editing.value = null }
</script>

<template>
  <div class="list-view">
    <div class="view-controls"><div class="segmented-control"><button :class="{ active: group === 'list' }" @click="group = 'list'">By list</button><button :class="{ active: group === 'assignee' }" @click="group = 'assignee'">By assignee</button><button :class="{ active: group === 'label' }" @click="group = 'label'">By label</button></div><label>Sort <select v-model="sort"><option value="manual">Manual</option><option value="due">Due date</option><option value="priority">Priority</option><option value="title">Title</option></select></label></div>
    <div class="flat-list">
      <div class="flat-list-head"><span>Card</span><span>Assignee</span><span>Labels</span><span>Due</span><span>Estimate</span><span>Status</span></div>
      <template v-for="item in groups" :key="item.id"><div v-if="item.cards.length" class="flat-group-title">{{ item.title }} <span>{{ item.cards.length }}</span></div><div v-for="card in item.cards" :key="card.id" class="flat-row" @dblclick="startEdit(card)">
        <div class="flat-title"><span class="drag-grip">⠿</span><input v-if="editing === card.id" v-model="title" @blur="save(card)" @keydown.enter="save(card)" @keydown.esc="editing = null" autofocus /><button v-else @click="emit('open-card', card.id)">{{ card.title }}</button><span v-if="card.completed" class="complete-pill">Done</span></div>
        <div class="flat-members"><span v-for="id in card.members" :key="id" class="avatar small" :style="{ '--avatar': members.find((member) => member.id === id)?.color || '#999' }" :title="memberName(id)">{{ memberName(id).slice(0, 2).toUpperCase() }}</span><span v-if="!card.members?.length" class="muted">—</span></div>
        <div class="flat-labels"><span v-for="name in card.labels" :key="name" class="label-chip" :style="{ '--label': labels.find((label) => label.name === name)?.color || '#999' }">{{ name }}</span></div>
        <span :class="{ overdue: card.dueDate && new Date(card.dueDate) < new Date(new Date().toDateString()) }">{{ card.dueDate?.slice(0, 10) || '—' }}</span><span>{{ card.estimateHours ? `${card.estimateHours}h` : '—' }}</span>
        <select :value="card.listId" @change="emit('move-card', card.id, $event.target.value)"><option v-for="list in lists" :key="list.id" :value="list.id">{{ list.title }}</option></select>
      </div></template>
      <div v-if="!cards.length" class="empty-note">No cards match the current filters.</div>
    </div>
  </div>
</template>
