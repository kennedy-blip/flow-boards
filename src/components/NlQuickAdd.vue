<script setup>
import { computed, ref } from 'vue'
import { parseTaskNl } from '../engines/taskIntelligenceMirror.js'
const props = defineProps({ members: Array })
const emit = defineEmits(['create'])
const input = ref('')
const parsed = computed(() => input.value.trim() ? parseTaskNl(input.value) : null)
const matchedMember = computed(() => parsed.value?.assignee ? props.members.find((member) => member.name.split(' ')[0].toLowerCase() === parsed.value.assignee.toLowerCase()) : null)
const submit = () => {
  if (!parsed.value) return
  emit('create', { ...parsed.value, memberIds: matchedMember.value ? [matchedMember.value.id] : [] })
  input.value = ''
}
</script>

<template>
  <form class="nl-quick-add" @submit.prevent="submit">
    <span class="nl-spark">✦</span>
    <input v-model="input" placeholder="Add a task naturally… “Design login with Maya next Friday 3h #urgent”" aria-label="Natural language quick add" />
    <div v-if="parsed" class="nl-preview">
      <span v-if="parsed.assignee" class="preview-chip">@{{ parsed.assignee }}</span>
      <span v-if="parsed.dueDate" class="preview-chip">{{ parsed.dueDate }}</span>
      <span v-if="parsed.estimateHours" class="preview-chip">{{ parsed.estimateHours }}h</span>
      <span v-for="label in parsed.labels" :key="label.name" class="preview-chip">#{{ label.name }}</span>
      <span v-if="parsed.priority" class="preview-chip priority">!{{ parsed.priority }}</span>
    </div>
    <kbd>↵</kbd>
  </form>
</template>
