<script setup>
import { ref } from 'vue'
import { useRoleStore } from '../stores/role.js'
const role = useRoleStore()
const open = ref(false)
</script>

<template>
  <div class="popover-anchor">
    <button class="role-chip" :style="{ '--role-color': role.current.color }" @click="open = !open" :aria-expanded="open">
      <span class="status-dot" />{{ role.current.name }} · {{ role.current.title }}
    </button>
    <div v-if="open" class="popover role-popover">
      <div class="popover-title">Live role preview</div>
      <p class="muted small">Every tier is free. Switch anytime to inspect permissions.</p>
      <button v-for="item in role.roles" :key="item.id" class="role-option" :class="{ selected: role.role === item.id }" @click="role.setRole(item.id); open = false">
        <span class="status-dot" :style="{ background: item.color }" />
        <span><strong>{{ item.name }}</strong><small>{{ item.title }}</small></span>
        <span v-if="role.role === item.id">✓</span>
      </button>
    </div>
  </div>
</template>
