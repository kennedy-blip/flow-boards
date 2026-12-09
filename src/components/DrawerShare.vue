<script setup>
import { computed, ref } from 'vue'
import DrawerShell from './DrawerShell.vue'
import QrSvg from './QrSvg.vue'
import { useBoardStore } from '../stores/board.js'
import { useRoleStore } from '../stores/role.js'
import { createShareCode, inviteUrl, parseShareCode, remapSharedDocument } from '../engines/shareCodes.js'
import { exportBoardJson, exportCardsCsv, exportCardsIcs, printBoardReport } from '../db/exporter.js'

const props = defineProps({ modelValue: Boolean })
const emit = defineEmits(['update:modelValue', 'toast'])
const board = useBoardStore()
const role = useRoleStore()
const tab = ref('invite')
const email = ref('')
const guestRole = ref('viewer')
const importCode = ref('')
const importPreview = ref(null)
const importError = ref('')
const code = computed(() => board.currentBoard ? createShareCode(board.currentBoard, board.state) : '')
const link = computed(() => code.value ? inviteUrl(code.value, board.currentBoard.id) : '')
const qrValue = computed(() => link.value || code.value)

const copy = async (value, label) => {
  try { await navigator.clipboard.writeText(value) }
  catch {
    const textarea = document.createElement('textarea'); textarea.value = value; document.body.appendChild(textarea); textarea.select(); document.execCommand('copy'); textarea.remove()
  }
  emit('toast', `${label} copied`)
}
const invite = () => {
  if (!role.can('guests')) { emit('toast', 'Switch to Pro or Admin to invite guests'); return }
  if (!email.value.includes('@')) { emit('toast', 'Enter a valid guest email'); return }
  board.updateBoard({ guests: [...(board.currentBoard.guests ?? []), { id: crypto.randomUUID(), email: email.value, role: guestRole.value, invitedAt: new Date().toISOString() }] })
  email.value = ''
  emit('toast', 'Guest permission saved to this board')
}
const removeGuest = (id) => board.updateBoard({ guests: (board.currentBoard.guests ?? []).filter((guest) => guest.id !== id) })
const validateImport = () => {
  importError.value = ''; importPreview.value = null
  try { importPreview.value = parseShareCode(importCode.value) } catch (error) { importError.value = error.message }
}
const importBoard = () => {
  if (!importPreview.value) return
  const document = remapSharedDocument(importPreview.value)
  board.importDocument(document)
  importCode.value = ''; importPreview.value = null; tab.value = 'invite'
  emit('update:modelValue', false)
  emit('toast', 'Shared board imported as a new offline board')
}
const exportJson = () => exportBoardJson(board.currentBoard, board.state)
const exportCsv = () => exportCardsCsv(board.boardCards, board.lists)
const exportIcs = () => exportCardsIcs(board.boardCards)
const printReport = () => printBoardReport(board.currentBoard, board.boardCards, board.lists, board.metrics)
</script>

<template>
  <DrawerShell :model-value="modelValue" @update:model-value="emit('update:modelValue', $event)" title="Share & export" eyebrow="Guests · QR · portable backups" width="480px">
    <div class="segmented-control share-tabs"><button :class="{ active: tab === 'invite' }" @click="tab = 'invite'">Invite</button><button :class="{ active: tab === 'export' }" @click="tab = 'export'">Export</button><button :class="{ active: tab === 'import' }" @click="tab = 'import'">Import</button></div>
    <template v-if="tab === 'invite'">
      <div class="share-qr-panel"><QrSvg :value="qrValue" :size="210" /><div><span class="eyebrow">FLOW-BOARD://v1</span><h3>Scan to open this board</h3><p>The QR contains a checksummed, portable board snapshot when it fits. Large boards use the copyable invite link. No account is required.</p><button class="primary-button compact" @click="copy(link.value, 'Invite link')">↗ Copy invite link</button></div></div>
      <label class="builder-label">Share code<textarea :value="code" readonly rows="4" @focus="$event.target.select()" /></label>
      <div class="share-actions"><button class="secondary-button compact" @click="copy(code.value, 'Share code')">Copy code</button><button class="secondary-button compact" @click="copy(link.value, 'Invite link')">Copy link</button></div>
      <div class="collab-transport"><span class="live-dot" /><div><strong>Live collaboration</strong><p>Open the invite link in another tab to merge CRDT edits in real time. Remote device sync uses the optional Go API; offline edits always merge without data loss.</p></div></div>
      <h3 class="drawer-section-title">Board guests</h3>
      <div v-for="guest in board.currentBoard?.guests" :key="guest.id" class="member-row"><span class="avatar" style="--avatar:#79d9ff">{{ guest.email.slice(0, 2).toUpperCase() }}</span><span><strong>{{ guest.email }}</strong><small>Board-level permission</small></span><span class="permission-pill">{{ guest.role }}</span><button class="quiet-button" @click="removeGuest(guest.id)">✕</button></div>
      <form class="inline-form" @submit.prevent="invite"><input v-model="email" type="email" placeholder="guest@example.com" /><select v-model="guestRole"><option value="viewer">Viewer</option><option value="commenter">Commenter</option><option value="editor">Editor</option></select><button class="primary-button compact">Invite</button></form>
      <p v-if="!role.can('guests')" class="permission-note">Guest invites are included in the Manager role preview. Switch to Pro or Admin — always free.</p>
    </template>
    <template v-else-if="tab === 'export'">
      <div class="export-intro"><span>↗</span><div><h3>Your data, without lock-in.</h3><p>Export a complete backup or a portable view. Every file is generated from the live board.</p></div></div>
      <div class="export-list"><button @click="exportJson"><span>▤</span><span><strong>Full board backup</strong><small>Board, lists, cards, comments, attachments, and CRDT state · JSON</small></span><b>↓</b></button><button @click="exportCsv"><span>▦</span><span><strong>Cards spreadsheet</strong><small>Assignees, labels, dates, estimates, and dependencies · CSV</small></span><b>↓</b></button><button @click="exportIcs"><span>▣</span><span><strong>Calendar feed</strong><small>Due dates as all-day events · iCalendar ICS</small></span><b>↓</b></button><button @click="printReport"><span>◫</span><span><strong>Printable report</strong><small>Clean project summary with print styles</small></span><b>↗</b></button></div>
      <div class="export-note">Attachments remain embedded in JSON backups. CSV and ICS contain card metadata only.</div>
    </template>
    <template v-else>
      <div class="export-intro"><span>↡</span><div><h3>Bring a board with you.</h3><p>Paste a FLOW-BOARD://v1 code. The checksum is verified before anything is imported.</p></div></div>
      <label class="builder-label">Share code<textarea v-model="importCode" rows="7" placeholder="FLOW-BOARD://v1:…" @input="importPreview = null; importError = ''" /></label>
      <div v-if="importError" class="schedule-error">{{ importError }}</div>
      <div v-if="importPreview" class="import-preview"><span class="board-mini"><i /><i /><i /></span><div><strong>{{ importPreview.board.title }}</strong><small>{{ importPreview.lists.length }} lists · {{ importPreview.cards.length }} cards</small></div><span>✓ Checksum valid</span></div>
      <div class="builder-actions"><button class="secondary-button compact" @click="validateImport">Validate code</button><button class="primary-button compact" :disabled="!importPreview" @click="importBoard">Import as new board</button></div>
    </template>
  </DrawerShell>
</template>
