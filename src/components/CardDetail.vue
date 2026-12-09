<script setup>
import { computed, ref, watch } from 'vue'
import DepthPushModal from './DepthPushModal.vue'
import { cardProgress } from '../engines/boardModel.js'

const props = defineProps({
  modelValue: Boolean, card: Object, lists: Array, members: Array, labels: Array, cards: Array, boards: Array
})
const emit = defineEmits(['update:modelValue', 'update', 'delete', 'focus', 'toast', 'copy-card', 'move-card', 'save-template'])
const draft = ref(null)
const comment = ref('')
const checklistDraft = ref('')
const confirmDelete = ref(false)
const attachmentInput = ref(null)
const targetBoardId = ref('')
const targetListId = ref('')
const targetLists = computed(() => props.lists.filter((list) => list.boardId === targetBoardId.value))
const covers = ['violet', 'blue', 'mint', 'sunset', 'rose', 'none']
const progress = computed(() => draft.value ? cardProgress(draft.value) : 0)
const cardLabels = computed(() => draft.value?.labels ?? [])
const cardMembers = computed(() => draft.value?.members ?? [])

watch(() => [props.modelValue, props.card], () => {
  if (props.modelValue && props.card) {
    draft.value = JSON.parse(JSON.stringify(props.card))
    const sourceBoardId = props.lists.find((list) => list.id === props.card.listId)?.boardId
    targetBoardId.value = props.boards.find((board) => board.id !== sourceBoardId)?.id ?? props.boards[0]?.id ?? ''
    targetListId.value = targetLists.value[0]?.id ?? ''
  }
}, { immediate: true, deep: true })

const update = (patch) => {
  if (!draft.value) return
  Object.assign(draft.value, patch)
  emit('update', draft.value.id, patch)
}
const close = () => emit('update:modelValue', false)
const saveAndClose = () => { emit('update', draft.value.id, draft.value); close() }
const onKey = (event) => { if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') { event.preventDefault(); saveAndClose() } }
const toggleMember = (id) => update({ members: cardMembers.value.includes(id) ? cardMembers.value.filter((member) => member !== id) : [...cardMembers.value, id] })
const toggleLabel = (name) => update({ labels: cardLabels.value.includes(name) ? cardLabels.value.filter((label) => label !== name) : [...cardLabels.value, name] })
const addCheck = () => { if (!checklistDraft.value.trim()) return; update({ checklist: [...(draft.value.checklist ?? []), { id: crypto.randomUUID(), title: checklistDraft.value.trim(), done: false }] }); checklistDraft.value = '' }
const toggleCheck = (id) => update({ checklist: draft.value.checklist.map((item) => item.id === id ? { ...item, done: !item.done } : item) })
const removeCheck = (id) => update({ checklist: draft.value.checklist.filter((item) => item.id !== id) })
const addComment = () => { if (!comment.value.trim()) return; update({ comments: [...(draft.value.comments ?? []), { id: crypto.randomUUID(), author: 'You', text: comment.value.trim(), createdAt: new Date().toISOString() }] }); comment.value = '' }
const files = (event) => {
  const file = event.target.files?.[0]
  if (!file) return
  const reader = new FileReader()
  reader.onload = () => update({ attachments: [...(draft.value.attachments ?? []), { id: crypto.randomUUID(), name: file.name, size: file.size, type: file.type, dataUrl: reader.result }] })
  reader.readAsDataURL(file)
  event.target.value = ''
}
watch(targetBoardId, () => { targetListId.value = targetLists.value[0]?.id ?? '' })
const toggleDependency = (id) => {
  const existing = draft.value.dependencies ?? []
  update({ dependencies: existing.some((dependency) => (typeof dependency === 'string' ? dependency : dependency.id) === id) ? existing.filter((dependency) => (typeof dependency === 'string' ? dependency : dependency.id) !== id) : [...existing, id] })
}
</script>

<template>
  <DepthPushModal :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" side size="card" :title="draft?.title || 'Card details'" subtitle="Everything about this piece of work, in one place" @close="close">
    <div v-if="draft" class="card-detail" @keydown="onKey">
      <div class="detail-cover" :class="draft.cover?.value || 'none'" :style="draft.cover?.type === 'image' ? { backgroundImage: `url(${JSON.stringify(draft.cover.value)})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}">
        <div class="cover-picker">
          <button v-for="color in covers" :key="color" :class="[color, { selected: (draft.cover?.value || 'none') === color }]" :aria-label="`${color} cover`" @click="update({ cover: color === 'none' ? null : { type: 'gradient', value: color } })" />
          <input placeholder="or image URL" :value="draft.cover?.type === 'image' ? draft.cover.value : ''" @change="update({ cover: $event.target.value ? { type: 'image', value: $event.target.value } : null })" />
        </div>
      </div>
      <div class="detail-title-row">
        <textarea v-model="draft.title" class="detail-title" rows="1" @change="update({ title: draft.title })" aria-label="Card title" />
        <div class="detail-title-actions"><button class="secondary-button compact" @click="emit('save-template', draft.id)">Save template</button><button class="primary-button" @click="emit('focus', draft.id)">▶ Do-Mode</button></div>
      </div>
      <div class="detail-grid">
        <main class="detail-main">
          <section class="detail-section">
            <h3>Description</h3>
            <textarea v-model="draft.description" class="rich-description" rows="4" placeholder="Add context, links, or acceptance criteria…" @change="update({ description: draft.description })" />
          </section>
          <section class="detail-section">
            <div class="section-heading"><h3>Checklist</h3><span>{{ progress }}%</span></div>
            <div class="checklist-progress"><span :style="{ width: `${progress}%` }" /></div>
            <div v-for="item in draft.checklist" :key="item.id" class="checklist-item">
              <button :class="{ done: item.done }" @click="toggleCheck(item.id)">{{ item.done ? '✓' : '' }}</button>
              <span :class="{ done: item.done }">{{ item.title }}</span>
              <button class="quiet-button" @click="removeCheck(item.id)">✕</button>
            </div>
            <form class="inline-form" @submit.prevent="addCheck"><input v-model="checklistDraft" placeholder="Add a checklist item" /><button class="secondary-button compact">Add</button></form>
          </section>
          <section class="detail-section">
            <div class="section-heading"><h3>Attachments</h3><button class="text-button" @click="attachmentInput.click()">＋ Upload</button></div>
            <input ref="attachmentInput" type="file" hidden @change="files" />
            <div v-if="!draft.attachments?.length" class="empty-note">Drop in references, mockups, or documents. Files stay in your offline vault.</div>
            <a v-for="file in draft.attachments" :key="file.id" class="attachment" :href="file.dataUrl" :download="file.name">
              <span class="file-icon">⌁</span><span><strong>{{ file.name }}</strong><small>{{ Math.ceil(file.size / 1024) }} KB</small></span><span>↓</span>
            </a>
          </section>
          <section v-if="draft.activity?.length" class="detail-section"><h3>Card activity</h3><div v-for="item in draft.activity.slice(0, 8)" :key="item.id" class="card-activity-item"><span class="activity-dot" /><div><strong>{{ item.text }}</strong><small>{{ item.actor }} · {{ new Date(item.createdAt).toLocaleString() }}</small></div></div></section>
          <section class="detail-section">
            <div class="section-heading"><h3>Comments & activity</h3><span>{{ draft.comments?.length || 0 }}</span></div>
            <div v-for="item in draft.comments" :key="item.id" class="comment"><span class="avatar" :style="{ '--avatar': '#a78bfa' }">{{ item.author.slice(0, 2).toUpperCase() }}</span><div><strong>{{ item.author }}</strong><p>{{ item.text }}</p><small>{{ new Date(item.createdAt).toLocaleString() }}</small></div></div>
            <form class="comment-form" @submit.prevent="addComment"><input v-model="comment" placeholder="Write a comment… use @name to mention" /><button class="primary-button compact">Send</button></form>
          </section>
        </main>
        <aside class="detail-sidebar">
          <section class="property-group"><label>Status</label><select :value="draft.listId" @change="update({ listId: $event.target.value })"><option v-for="list in lists" :key="list.id" :value="list.id">{{ list.title }}</option></select></section>
          <section class="property-group"><label>Assignees</label><button v-for="member in members" :key="member.id" class="property-toggle" @click="toggleMember(member.id)"><span class="avatar small" :style="{ '--avatar': member.color }">{{ member.initials }}</span>{{ member.name }}<span>{{ cardMembers.includes(member.id) ? '✓' : '' }}</span></button></section>
          <section class="property-group"><label>Labels</label><div class="label-picker"><button v-for="label in labels" :key="label.name" :style="{ '--label': label.color }" :class="{ selected: cardLabels.includes(label.name) }" @click="toggleLabel(label.name)">{{ label.name }}</button></div></section>
          <section class="property-group two-column"><div><label>Start</label><input type="date" :value="draft.startDate?.slice(0, 10)" @change="update({ startDate: $event.target.value })" /></div><div><label>Due</label><input type="date" :value="draft.dueDate?.slice(0, 10)" @change="update({ dueDate: $event.target.value })" /></div></section>
          <section class="property-group"><label>Estimate (hours)</label><input type="number" min="0" step="0.5" :value="draft.estimateHours" @change="update({ estimateHours: Number($event.target.value) })" /></section>
          <section class="property-group"><label>Priority</label><select :value="draft.priority" @change="update({ priority: $event.target.value })"><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></section>
          <section class="property-group"><label>Dependencies</label><select multiple size="4" :value="(draft.dependencies ?? []).map((dependency) => typeof dependency === 'string' ? dependency : dependency.id)" @change="update({ dependencies: [...$event.target.selectedOptions].map((option) => option.value) })"><option v-for="card in cards.filter((item) => item.id !== draft.id)" :key="card.id" :value="card.id">{{ card.title }}</option></select><small class="muted">Finish-to-start by default. Relink in Timeline.</small></section>
          <section class="property-group"><label>Copy or move across boards</label><select v-model="targetBoardId"><option v-for="board in boards" :key="board.id" :value="board.id">{{ board.title }}</option></select><select v-model="targetListId"><option v-for="list in targetLists" :key="list.id" :value="list.id">{{ list.title }}</option></select><div class="cross-board-actions"><button class="secondary-button compact" @click="emit('copy-card', draft.id, targetBoardId, targetListId)">Copy</button><button class="secondary-button compact" @click="emit('move-card', draft.id, targetBoardId, targetListId)">Move</button></div></section>
          <section class="property-group"><label>Reminder</label><label class="switch-row"><input type="checkbox" :checked="draft.reminder" @change="update({ reminder: $event.target.checked })" /><span>Notify before due</span></label></section>
          <section class="property-group danger-zone"><button v-if="!confirmDelete" class="danger-button" @click="confirmDelete = true">Delete card</button><template v-else><span>Are you sure?</span><div><button class="text-button" @click="confirmDelete = false">Cancel</button><button class="danger-button" @click="emit('delete', draft.id)">Delete</button></div></template></section>
        </aside>
      </div>
    </div>
  </DepthPushModal>
</template>
