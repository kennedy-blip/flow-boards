<script setup>
import { ref } from 'vue'
const props = defineProps({ list: Object, cards: Array, members: Array, labels: Array, selectedIds: Array, dragTarget: Boolean, cardTemplates: Array })
const emit = defineEmits(['add-card', 'update-list', 'archive-list', 'open-card', 'card-pointerdown', 'select-card', 'drop-list', 'apply-template'])
const adding = ref(false)
const editing = ref(false)
const draft = ref('')
const title = ref(props.list.title)
const startAdd = () => { adding.value = true; draft.value = ''; setTimeout(() => document.querySelector(`[data-add-list="${props.list.id}"] input`)?.focus(), 30) }
const submit = () => { if (draft.value.trim()) emit('add-card', props.list.id, draft.value.trim()); adding.value = false; draft.value = '' }
const saveTitle = () => { const next = title.value.trim(); if (next && next !== props.list.title) emit('update-list', props.list.id, { title: next }); else title.value = props.list.title; editing.value = false }
</script>

<template>
  <section class="flow-list" :class="{ 'drag-target': dragTarget }" :data-list-id="list.id">
    <header class="list-header" draggable="true" @dragstart="event.dataTransfer.setData('text/list-id', list.id)" @dragover.prevent @drop="emit('drop-list', event)">
      <span class="list-accent" :style="{ background: list.accent || 'var(--accent)' }" />
      <input v-if="editing" v-model="title" class="list-title-input" @blur="saveTitle" @keydown.enter="saveTitle" @keydown.esc="editing = false; title = list.title" autofocus />
      <h2 v-else @dblclick="editing = true" :title="`${list.title} · double-click to rename`">{{ list.title }}</h2>
      <span class="list-count">{{ cards.length }}</span>
      <span class="list-spacer" />
      <button class="list-menu" @click="emit('archive-list', list.id)" title="Archive list" aria-label="Archive list">⋯</button>
    </header>
    <div class="list-cards">
      <slot />
      <button v-if="!cards.length && !adding" class="empty-list" @click="startAdd"><span>＋</span> Add the first card</button>
    </div>
    <footer class="list-footer">
      <div v-if="adding" class="inline-add" :data-add-list="list.id">
        <textarea v-model="draft" rows="2" placeholder="What needs to happen?" @keydown.enter.prevent="submit" @keydown.esc="adding = false" />
        <div><button class="text-button" @click="adding = false">Cancel</button><button class="primary-button compact" @click="submit">Add card</button></div>
      </div>
      <select v-if="cardTemplates?.length" class="template-select" :value="''" @change="emit('apply-template', list.id, $event.target.value); $event.target.value = ''"><option value="">＋ From card template</option><option v-for="template in cardTemplates" :key="template.id" :value="template.id">{{ template.name }}</option></select>
      <button class="add-card-button" @click="startAdd"><span>＋</span> Add a card</button>
    </footer>
  </section>
</template>
