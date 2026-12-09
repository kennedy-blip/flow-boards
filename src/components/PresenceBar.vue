<script setup>
import { computed } from 'vue'
const props = defineProps({ peers: Object })
const list = computed(() => Object.values(props.peers ?? {}))
</script>

<template>
  <div v-if="list.length" class="presence-bar"><span class="presence-pulse" /><span class="avatar-stack"><span v-for="peer in list" :key="peer.actor" class="avatar" :style="{ '--avatar': peer.color }" :title="`${peer.name} · live`">{{ peer.name.slice(0, 2).toUpperCase() }}</span></span><span>{{ list.length }} live</span></div>
</template>
