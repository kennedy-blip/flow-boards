<script setup>
import { computed } from 'vue'
const props = defineProps({ result: Object })
const emit = defineEmits(['open-planning'])
const label = computed(() => props.result?.criticalPath?.map((id) => props.result.taskMap?.[id]?.title ?? id).join(' → '))
</script>

<template>
  <div v-if="result" class="critical-path-banner" :class="{ invalid: !result.valid }">
    <span class="critical-icon">{{ result.valid ? 'ϟ' : '!' }}</span>
    <div v-if="result.valid"><strong>Critical path · {{ result.duration }} days</strong><span>{{ label }}</span></div>
    <div v-else><strong>Schedule needs attention</strong><span>{{ result.error }}. Add or correct dependencies to calculate float.</span></div>
    <button class="text-button" @click="emit('open-planning')">Inspect engine →</button>
  </div>
</template>
