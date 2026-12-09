<script setup>
import { ref } from 'vue'
import { useThemeStore } from '../stores/theme.js'
const theme = useThemeStore()
const open = ref(false)
</script>

<template>
  <div class="popover-anchor">
    <button class="icon-button" @click="open = !open" aria-label="Choose theme">◐</button>
    <div v-if="open" class="popover theme-popover">
      <div class="popover-title">Surface theme</div>
      <button v-for="item in theme.themes" :key="item.id" class="theme-option" :class="{ selected: theme.theme === item.id }" @click="theme.apply(item.id); open = false">
        <span class="theme-swatch" :data-theme="item.id" />
        <span><strong>{{ item.name }}</strong><small>{{ item.description }}</small></span>
        <span v-if="theme.theme === item.id">✓</span>
      </button>
      <div class="eco-note">Eco-Glass activates automatically on low-power devices.</div>
    </div>
  </div>
</template>
