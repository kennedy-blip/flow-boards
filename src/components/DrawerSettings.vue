<script setup>
import { useSettingsStore } from '../stores/settings.js'
import { useThemeStore } from '../stores/theme.js'
import { useRoleStore } from '../stores/role.js'
import DrawerShell from './DrawerShell.vue'
defineProps({ modelValue: Boolean })
const emit = defineEmits(['open-gatekeeper', 'open-download'])
const settings = useSettingsStore()
const theme = useThemeStore()
const role = useRoleStore()
const presets = [
  { id: 'guided', name: 'Guided', description: 'Hints, parsing previews, and explanations' },
  { id: 'manager', name: 'Manager', description: 'Full manual control across every view' },
  { id: 'focus', name: 'Focus', description: 'Today-first board and quiet notifications' }
]
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" title="Studio settings" eyebrow="Make FLOW-BOARDS yours">
    <section class="settings-section"><h3>Assist preset</h3><div class="preset-list"><button v-for="preset in presets" :key="preset.id" :class="{ selected: settings.settings.preset === preset.id }" @click="settings.update({ preset: preset.id, showHints: preset.id === 'guided', notifications: preset.id !== 'focus' })"><span class="radio-dot" /><span><strong>{{ preset.name }}</strong><small>{{ preset.description }}</small></span></button></div></section>
    <section class="settings-section"><h3>Appearance</h3><div class="theme-grid"><button v-for="item in theme.themes" :key="item.id" :class="{ selected: theme.theme === item.id }" @click="theme.apply(item.id)"><span class="theme-swatch large" :data-theme="item.id" /><strong>{{ item.name }}</strong></button></div><label class="switch-row"><input type="checkbox" v-model="settings.settings.reducedMotion" /><span>Reduce motion</span></label></section>
    <section class="settings-section"><h3>Device preview</h3><label class="switch-row"><input type="checkbox" v-model="settings.settings.phoneFrame" /><span>390 × 844 Android frame preview</span></label><p class="muted small">The same live app remains fully interactive inside the frame.</p></section>
    <section class="settings-section"><h3>Focus defaults</h3><div class="three-column"><label>Work<input type="number" min="1" max="120" v-model.number="settings.settings.workMinutes" /></label><label>Break<input type="number" min="1" max="60" v-model.number="settings.settings.breakMinutes" /></label><label>Long break<input type="number" min="1" max="90" v-model.number="settings.settings.longBreakMinutes" /></label></div><label class="switch-row"><input type="checkbox" v-model="settings.settings.autoLogTime" /><span>Automatically log focus time to cards</span></label></section>
    <section class="settings-section"><h3>Android & sensors</h3><div class="settings-link-row"><button class="secondary-button compact" @click="emit('open-gatekeeper')">◎ Sensor gatekeeper</button><button class="secondary-button compact" @click="emit('open-download')">↓ Download APK</button></div></section>
    <section class="settings-section"><h3>Role preview</h3><div class="segmented-control"><button v-for="item in role.roles" :key="item.id" :class="{ active: role.role === item.id }" @click="role.setRole(item.id)">{{ item.name }}</button></div><p class="muted small">{{ role.current.title }} · {{ role.current.capabilities.length }} capabilities active. No paid upgrade is required.</p></section>
  </DrawerShell>
</template>
