<script setup>
import DrawerShell from './DrawerShell.vue'
defineProps({ modelValue: Boolean, active: String })
const emit = defineEmits(['update:modelValue', 'select'])
const views = [
  { id: 'board', name: 'Board', icon: '▦', description: 'Drag, drop, and move work forward', shortcut: '1' },
  { id: 'list', name: 'List', icon: '☷', description: 'A sortable, grouped view of every card', shortcut: '2' },
  { id: 'calendar', name: 'Calendar', icon: '▣', description: 'Month and week planning by due date', shortcut: '3' },
  { id: 'gantt', name: 'Timeline', icon: '↦', description: 'Dependencies, float, and critical path', shortcut: '4' }
]
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Choose your view" eyebrow="One data model · four perspectives">
    <div class="view-picker"><button v-for="view in views" :key="view.id" :class="{ selected: active === view.id }" @click="emit('select', view.id); emit('update:modelValue', false)"><span class="view-picker-icon">{{ view.icon }}</span><span><strong>{{ view.name }}</strong><small>{{ view.description }}</small></span><kbd>{{ view.shortcut }}</kbd></button></div>
    <div class="view-sync-note"><span class="live-dot" /><div><strong>Always in sync</strong><p>Every edit updates the same offline CRDT document, so switching views never creates a second version of your work.</p></div></div>
  </DrawerShell>
</template>
