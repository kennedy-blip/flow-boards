<script setup>
import { onMounted, ref } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useBoardStore } from '../stores/board.js'
import { idb } from '../db/idb.js'
import { STORES } from '../db/schema.js'
defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast'])
const board = useBoardStore()
const counts = ref({})
const load = async () => {
  board.refreshSyncQueue()
  for (const [name, store] of Object.entries(STORES)) counts.value[name] = await idb.count(store).catch(() => 0)
}
onMounted(load)
const flush = async () => { const result = await board.flush(); emit('toast', result.offline ? 'Offline — queue is safe and will retry on reconnect' : `${result.flushed} operations synced`) }
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Offline sync queue" eyebrow="IndexedDB · zero-loss retry">
    <div class="sync-status-card"><span class="sync-status-icon" :class="board.syncState">{{ board.syncState }}</span><div><strong>{{ board.syncQueue.length }} queued operations</strong><p>Local CRDT state is authoritative. The optional Go server receives batches with exponential backoff.</p></div><button class="primary-button compact" @click="flush">Flush now</button></div>
    <div class="sync-queue-list"><div v-for="item in board.syncQueue" :key="item.id" class="sync-queue-item"><span class="queue-type">{{ item.type }}</span><div><strong>{{ item.payload?.operations?.length ?? 1 }} operation(s)</strong><small>{{ new Date(item.createdAt).toLocaleString() }} · {{ item.retries }} retries</small></div><span class="permission-pill">{{ item.status }}</span></div><div v-if="!board.syncQueue.length" class="empty-note">The queue is empty. Every local change is saved in the vault.</div></div>
    <h3 class="drawer-section-title">IndexedDB vault · 5 object stores</h3>
    <div class="store-counts"><div v-for="(count, name) in counts" :key="name"><span>{{ name }}</span><strong>{{ count }}</strong></div></div>
  </DrawerShell>
</template>
