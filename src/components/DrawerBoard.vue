<script setup>
import { ref } from 'vue'
import DrawerShell from './DrawerShell.vue'
import { useBoardStore } from '../stores/board.js'
const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast'])
const board = useBoardStore()
const tab = ref('boards')
const newTitle = ref('')
const guestEmail = ref('')
const guestRole = ref('viewer')

const create = () => {
  if (!newTitle.value.trim()) return
  board.createNewBoard({ title: newTitle.value.trim(), description: 'A fresh workspace for your next idea.' })
  newTitle.value = ''
  emit('toast', 'Board created')
}
const template = (kind) => {
  const presets = {
    blank: { title: 'Untitled board', lists: ['To Do', 'Doing', 'Done'] },
    launch: { title: 'Product launch', lists: ['Discover', 'Build', 'Launch'] },
    sprint: { title: 'Sprint board', lists: ['Backlog', 'This sprint', 'Review', 'Done'] }
  }
  const preset = presets[kind]
  const created = board.createNewBoard({ title: preset.title, description: 'Created from a FLOW-BOARDS template.' })
  for (const list of board.lists) board.deleteList(list.id)
  for (const title of preset.lists) board.addList(title)
  emit('toast', `${preset.title} template ready`)
}
const invite = () => {
  if (!guestEmail.value.includes('@')) return
  board.updateBoard({ guests: [...(board.currentBoard.guests ?? []), { id: crypto.randomUUID(), email: guestEmail.value, role: guestRole.value, invitedAt: new Date().toISOString() }] })
  guestEmail.value = ''
  emit('toast', 'Guest permission saved locally')
}
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="$emit('update:modelValue', $event)" title="Your workspace" eyebrow="Boards · people · history">
    <div class="segmented-control"><button :class="{ active: tab === 'boards' }" @click="tab = 'boards'">Boards</button><button :class="{ active: tab === 'people' }" @click="tab = 'people'">People</button><button :class="{ active: tab === 'activity' }" @click="tab = 'activity'">Activity</button></div>
    <template v-if="tab === 'boards'">
      <div class="board-appearance"><label>Board accent</label><div class="accent-swatches"><button v-for="color in ['#9b8cff', '#59dfbd', '#70cfff', '#ffc46b', '#ff718d', '#9bc53d']" :key="color" :style="{ background: color }" :class="{ selected: board.currentBoard?.accent === color }" @click="board.updateBoard({ accent: color })" /></div><label>Surface</label><div class="surface-options"><button v-for="surface in ['aurora', 'mesh', 'plain', 'sunset']" :key="surface" :class="{ selected: board.currentBoard?.background === surface }" @click="board.updateBoard({ background: surface })">{{ surface }}</button></div></div>
      <form class="inline-form board-create" @submit.prevent="create"><input v-model="newTitle" placeholder="Name a new board" /><button class="primary-button compact">Create</button></form>
      <div class="board-list">
        <button v-for="item in board.boards" :key="item.id" class="board-list-item" :class="{ active: item.id === board.activeBoardId }" @click="board.setActiveBoard(item.id); emit('update:modelValue', false)">
          <span class="board-mini" :style="{ '--board-accent': item.accent }"><i /><i /><i /></span><span><strong>{{ item.title }}</strong><small>{{ item.starred ? 'Starred' : 'Board' }} · {{ item.members?.length || 0 }} members</small></span><span>{{ item.id === board.activeBoardId ? '✓' : '→' }}</span>
        </button>
      </div>
      <template v-if="Object.values(board.state.lists).some((list) => list.boardId === board.activeBoardId && list.archived)"><h3 class="drawer-section-title">Archived lists</h3><button v-for="list in Object.values(board.state.lists).filter((item) => item.boardId === board.activeBoardId && item.archived)" :key="list.id" class="archived-list-row" @click="board.restoreList(list.id)"><span>{{ list.title }}</span><b>Restore →</b></button></template>
      <h3 class="drawer-section-title">Start from a template</h3>
      <div class="template-grid"><button @click="template('blank')"><span>▦</span><strong>Blank canvas</strong><small>To Do · Doing · Done</small></button><button @click="template('launch')"><span>↗</span><strong>Product launch</strong><small>Discover to launch</small></button><button @click="template('sprint')"><span>◷</span><strong>Sprint</strong><small>Backlog to review</small></button></div>
    </template>
    <template v-else-if="tab === 'people'">
      <p class="muted">Members can edit this board. Guests can be limited to viewing or commenting.</p>
      <div class="member-row"><span class="avatar" style="--avatar:#b8a7ff">YO</span><span><strong>You</strong><small>Workspace owner</small></span><span class="permission-pill">Admin</span></div>
      <div v-for="member in board.members" :key="member.id" class="member-row"><span class="avatar" :style="{ '--avatar': member.color }">{{ member.initials }}</span><span><strong>{{ member.name }}</strong><small>{{ member.skills?.join(' · ') || 'Member' }}</small></span><span class="permission-pill">Editor</span></div>
      <form class="inline-form" @submit.prevent="invite"><input v-model="guestEmail" type="email" placeholder="guest@example.com" /><select v-model="guestRole"><option value="viewer">Viewer</option><option value="commenter">Commenter</option><option value="editor">Editor</option></select><button class="primary-button compact">Invite</button></form>
      <div v-for="guest in board.currentBoard?.guests" :key="guest.id" class="member-row"><span class="avatar" style="--avatar:#79d9ff">{{ guest.email.slice(0, 2).toUpperCase() }}</span><span><strong>{{ guest.email }}</strong><small>Invitation saved offline</small></span><span class="permission-pill">{{ guest.role }}</span></div>
    </template>
    <template v-else>
      <div class="activity-list"><div v-for="item in board.activities" :key="item.id" class="activity-item"><span class="activity-dot" /><div><strong>{{ item.text }}</strong><small>{{ item.actor }} · {{ new Date(item.createdAt).toLocaleString() }}</small></div></div><div v-if="!board.activities.length" class="empty-note">Your board activity will appear here.</div></div>
    </template>
  </DrawerShell>
</template>
