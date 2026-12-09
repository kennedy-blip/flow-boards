import { defineStore } from 'pinia'
import { computed, ref } from 'vue'

export const ROLES = [
  { id: 'standard', name: 'Standard', title: 'Member', color: '#8bd8ff', workspaceSlots: 3, capabilities: ['boards', 'views', 'focus', 'offline'] },
  { id: 'pro', name: 'Pro', title: 'Manager', color: '#b8a7ff', workspaceSlots: Infinity, capabilities: ['boards', 'views', 'focus', 'offline', 'automations', 'planning', 'share', 'dashboards', 'guests'] },
  { id: 'admin', name: 'Admin', title: 'Workspace Director', color: '#ffca7a', workspaceSlots: Infinity, capabilities: ['boards', 'views', 'focus', 'offline', 'automations', 'planning', 'share', 'dashboards', 'guests', 'governance', 'inspector'] }
]

export const useRoleStore = defineStore('role', () => {
  const role = ref(localStorage.getItem('flow-role') ?? 'pro')
  const current = computed(() => ROLES.find((entry) => entry.id === role.value) ?? ROLES[1])
  const can = (capability) => current.value.capabilities.includes(capability)
  const setRole = (next) => { role.value = next; localStorage.setItem('flow-role', next) }
  return { role, current, roles: ROLES, can, setRole }
})
