<script setup>
import { computed, ref, watch } from 'vue'
import DepthPushModal from './DepthPushModal.vue'
const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'action'])
const query = ref('')
const commands = [
  { id: 'new-card', label: 'Create a new card', hint: 'N', icon: '＋' },
  { id: 'board', label: 'Switch board', hint: 'B', icon: '▦' },
  { id: 'search', label: 'Search and filter cards', hint: '/', icon: '⌕' },
  { id: 'focus', label: 'Start Do-Mode', hint: 'F', icon: '◷' },
  { id: 'automations', label: 'Open automations', hint: 'A', icon: 'ϟ' },
  { id: 'planning', label: 'Open planning studio', hint: 'P', icon: '↗' },
  { id: 'theme', label: 'Cycle surface theme', hint: 'T', icon: '◐' },
  { id: 'settings', label: 'Open studio settings', hint: ',', icon: '⚙' }
]
const filtered = computed(() => commands.filter((command) => command.label.toLowerCase().includes(query.value.toLowerCase())))
watch(() => props.modelValue, (open) => { if (open) query.value = '' })
const run = (id) => { emit('action', id); emit('update:modelValue', false) }
</script>

<template>
  <DepthPushModal :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" title="Command palette" subtitle="Move at the speed of thought" size="command">
    <div class="command-search"><span>⌕</span><input v-model="query" placeholder="Type a command or search…" autofocus /><kbd>esc</kbd></div>
    <div class="command-list"><button v-for="command in filtered" :key="command.id" @click="run(command.id)"><span class="command-icon">{{ command.icon }}</span><strong>{{ command.label }}</strong><kbd>{{ command.hint }}</kbd></button></div>
  </DepthPushModal>
</template>
