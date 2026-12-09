<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useBoardStore } from './stores/board.js'
import { useThemeStore } from './stores/theme.js'
import { useSettingsStore } from './stores/settings.js'
import { useRoleStore } from './stores/role.js'
import { useSensorsStore } from './stores/sensors.js'
import GlassUnderlay from './components/GlassUnderlay.vue'
import PhoneFrame from './components/PhoneFrame.vue'
import GooeyFilter from './components/GooeyFilter.vue'
import ModuleOrb from './components/ModuleOrb.vue'
import RoleSwitcher from './components/RoleSwitcher.vue'
import ThemeSwitcher from './components/ThemeSwitcher.vue'
import BoardCanvas from './components/BoardCanvas.vue'
import CardDetail from './components/CardDetail.vue'
import NlQuickAdd from './components/NlQuickAdd.vue'
import DrawerBoard from './components/DrawerBoard.vue'
import DrawerSettings from './components/DrawerSettings.vue'
import CommandPalette from './components/CommandPalette.vue'
import ListView from './components/ListView.vue'
import CalendarView from './components/CalendarView.vue'
import GanttView from './components/GanttView.vue'
import DrawerViews from './components/DrawerViews.vue'
import DrawerAutomations from './components/DrawerAutomations.vue'
import DrawerPlanning from './components/DrawerPlanning.vue'
import DrawerDoMode from './components/DrawerDoMode.vue'
import FocusTimer from './components/FocusTimer.vue'
import DrawerShare from './components/DrawerShare.vue'
import PresenceBar from './components/PresenceBar.vue'
import GatekeeperDrawer from './components/GatekeeperDrawer.vue'
import DownloadHub from './components/DownloadHub.vue'
import RuntimeInspector from './components/RuntimeInspector.vue'
import SyncQueuePanel from './components/SyncQueuePanel.vue'
import { createCollaboration } from './engines/collab.js'
import { parseShareCode, remapSharedDocument } from './engines/shareCodes.js'
import { exportCardsCsv, exportCardsIcs } from './db/exporter.js'

const board = useBoardStore()
const theme = useThemeStore()
const settings = useSettingsStore()
const role = useRoleStore()
const sensors = useSensorsStore()
const route = useRoute()
const router = useRouter()
board.setTemplateToast((title) => showToast(`Card created from template: ${title}`))
const intro = ref(true)
const boardDrawer = ref(false)
const settingsDrawer = ref(false)
const commandPalette = ref(false)
const viewsDrawer = ref(false)
const automationsDrawer = ref(false)
const planningDrawer = ref(false)
const doModeDrawer = ref(false)
const focusCardId = ref(null)
const shareDrawer = ref(false)
const gatekeeperDrawer = ref(false)
const downloadDrawer = ref(false)
const inspectorOpen = ref(false)
const syncDrawer = ref(false)
const collabState = ref(null)
const viewItems = [
  { id: 'board', label: 'Board', icon: '▦' }, { id: 'list', label: 'List', icon: '☷' },
  { id: 'calendar', label: 'Calendar', icon: '▣' }, { id: 'gantt', label: 'Timeline', icon: '↦' }
]
const filterOpen = ref(false)
const bulkListId = ref('')
const activeCardId = ref(null)
const toastMessage = ref('')
const view = ref('board')
let toastTimer
let introTimer
let dueTimer
let gamepadTimer
let previousGamepadButtons = []
const notifiedDueCards = new Set()

const activeCard = computed(() => activeCardId.value ? board.cards.find((card) => card.id === activeCardId.value) : null)
const focusCard = computed(() => focusCardId.value ? board.cards.find((card) => card.id === focusCardId.value) : null)
const boardTitle = computed(() => board.currentBoard?.title ?? 'My Project')
const saveLabel = computed(() => ({ saved: 'All changes saved', saving: 'Saving…', 'local-only': 'Saved in this browser' }[board.saveState] ?? 'Saved'))
watch(() => board.activeBoardId, (id) => { if (id && route.params.boardId !== id) router.replace(`/board/${id}`) })
watch(() => board.lists.map((list) => list.id).join(','), () => { if (!board.lists.some((list) => list.id === bulkListId.value)) bulkListId.value = board.lists[0]?.id ?? '' })
watch(() => board.currentBoard?.accent, (accent) => {
  if (!accent || !/^#[0-9a-f]{6}$/i.test(accent)) return
  const number = parseInt(accent.slice(1), 16)
  document.documentElement.style.setProperty('--accent', accent)
  document.documentElement.style.setProperty('--accent-rgb', `${number >> 16 & 255}, ${number >> 8 & 255}, ${number & 255}`)
}, { immediate: true })

const showToast = (message) => {
  toastMessage.value = message
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastMessage.value = '' }, 3200)
}
const skipIntro = () => { intro.value = false; clearTimeout(introTimer) }
watch(() => board.ready, (ready) => { if (ready) skipIntro() })
const openCard = (id) => { activeCardId.value = id }
const addNaturalCard = (draft) => {
  const list = board.lists[0]
  if (!list) return
  const card = board.addCard(list.id, {
    title: draft.title, assigneeName: draft.assignee, members: draft.memberIds,
    dueDate: draft.dueDate, estimateHours: draft.estimateHours,
    labels: draft.labels.map((label) => label.name), priority: draft.priority ?? 'medium', recurrence: draft.recurrence
  })
  showToast(`“${card.title}” added to ${list.title}`)
  sensors.pulse()
}
const newCard = () => {
  const list = board.lists[0]
  if (!list) return
  const card = board.addCard(list.id, { title: 'Untitled card' })
  openCard(card.id)
  setTimeout(() => document.querySelector('.detail-title')?.focus(), 80)
}
const bulkMove = () => { if (!bulkListId.value) return; for (const id of board.selectedCardIds) board.moveCard(id, bulkListId.value); showToast(`${board.selectedCardIds.length} cards moved`); board.selectedCardIds = [] }
const bulkComplete = () => { for (const id of board.selectedCardIds) board.updateCard(id, { completed: true }); showToast(`${board.selectedCardIds.length} cards completed`); board.selectedCardIds = [] }
const bulkDelete = () => { const count = board.selectedCardIds.length; for (const id of board.selectedCardIds) board.deleteCard(id); board.selectedCardIds = []; showToast(`${count} cards deleted`) }
const copyAcross = (id, boardId, listId) => { board.copyCard(id, boardId, listId); showToast('Card copied to the selected board') }
const moveAcross = (id, boardId, listId) => { board.moveCard(id, listId); activeCardId.value = null; showToast('Card moved to the selected board') }
const selectCard = (id) => {
  board.selectedCardIds = board.selectedCardIds.includes(id) ? board.selectedCardIds.filter((cardId) => cardId !== id) : [...board.selectedCardIds, id]
}
const updateCard = (id, patch) => {
  if (patch.listId && patch.listId !== board.cards.find((card) => card.id === id)?.listId) board.moveCard(id, patch.listId)
  const { listId, ...fields } = patch
  board.updateCard(id, fields)
}
const openInspector = () => { if (role.can('inspector')) inspectorOpen.value = true; else showToast('Switch to the Admin role preview to open the Runtime Inspector') }
const cycleTheme = () => {
  const themes = ['obsidian', 'daylight', 'darkroom', 'eco']
  theme.apply(themes[(themes.indexOf(theme.theme) + 1) % themes.length])
}
const startFocus = (id) => { doModeDrawer.value = false; planningDrawer.value = false; activeCardId.value = null; focusCardId.value = id }
const logFocus = (id, session) => { board.addFocusSession(id, session); showToast(`${session.minutes} focus minutes logged to card`) }
const exportIcs = () => exportCardsIcs(board.boardCards)
const createCalendarCard = (input) => { const card = board.addCard(board.lists[0]?.id, { title: 'New scheduled task', ...input }); openCard(card.id) }
const commandAction = (id) => {
  if (id === 'new-card') newCard()
  if (id === 'board') boardDrawer.value = true
  if (id === 'search') filterOpen.value = true
  if (id === 'theme') cycleTheme()
  if (id === 'settings') settingsDrawer.value = true
  if (id === 'views') viewsDrawer.value = true
  if (id === 'automations') automationsDrawer.value = true
  if (id === 'planning') planningDrawer.value = true
  if (id === 'focus') doModeDrawer.value = true
}
const navigateCard = (delta) => {
  const ordered = board.lists.flatMap((list) => board.boardCards.filter((card) => card.listId === list.id))
  if (!ordered.length) return
  const current = ordered.findIndex((card) => card.selectedCardIds.includes(card.id))
  const next = current < 0 ? 0 : (current + delta + ordered.length) % ordered.length
  board.selectedCardIds = [ordered[next].id]
  document.querySelector(`[data-card-id="${CSS.escape(ordered[next].id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' })
}
const moveSelectedCard = (delta) => {
  const id = board.selectedCardIds[0]
  const card = board.cards.find((item) => item.id === id)
  if (!card) { showToast('Select a card first with the arrow keys'); return }
  const index = board.lists.findIndex((list) => list.id === card.listId)
  const target = board.lists[index + delta]
  if (!target) return
  board.moveCard(id, target.id)
  sensors.pulse()
  showToast(`Moved “${card.title}” to ${target.title}`)
}
const gamepadAction = (action) => {
  if (action === 'left' || action === 'up') navigateCard(-1)
  if (action === 'right' || action === 'down') navigateCard(1)
  if (action === 'open' && board.selectedCardIds[0]) openCard(board.selectedCardIds[0])
  if (action === 'move-left') moveSelectedCard(-1)
  if (action === 'move-right') moveSelectedCard(1)
}
const checkDueNotifications = () => {
  if (!settings.settings.notifications || !('Notification' in window) || Notification.permission !== 'granted') return
  const today = new Date().toDateString()
  for (const card of board.boardCards) {
    if (!card.dueDate || card.completed || new Date(card.dueDate).toDateString() !== today || notifiedDueCards.has(card.id)) continue
    new Notification('FLOW-BOARDS · due today', { body: card.title, tag: `due-${card.id}` })
    notifiedDueCards.add(card.id)
  }
}
const pollGamepad = () => {
  const pads = navigator.getGamepads?.() ?? []
  const pad = [...pads].find(Boolean)
  if (!pad) { previousGamepadButtons = []; return }
  const actions = { 14: 'left', 15: 'right', 12: 'up', 13: 'down', 0: 'open', 4: 'move-left', 5: 'move-right' }
  for (const [index, action] of Object.entries(actions)) {
    const pressed = Boolean(pad.buttons[index]?.pressed)
    if (pressed && !previousGamepadButtons[index]) gamepadAction(action)
    previousGamepadButtons[index] = pressed
  }
}
const toggleQuickLabel = (key) => {
  const card = board.cards.find((item) => item.id === activeCardId.value)
  const label = board.currentBoard?.labels?.[Number(key) - 1]
  if (!card || !label) return
  const labels = card.labels ?? []
  board.updateCard(card.id, { labels: labels.includes(label.name) ? labels.filter((name) => name !== label.name) : [...labels, label.name] })
}

const onKey = (event) => {
  const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName) || document.activeElement?.isContentEditable
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); commandPalette.value = !commandPalette.value; return }
  if (typing || intro.value) return
  if (event.key === '/') { event.preventDefault(); filterOpen.value = true; setTimeout(() => document.querySelector('.filter-search input')?.focus(), 50) }
  if (event.key.toLowerCase() === 'n') { event.preventDefault(); newCard() }
  if (event.key.toLowerCase() === 'b') boardDrawer.value = true
  if (event.key.toLowerCase() === 't') cycleTheme()
  if (event.key.toLowerCase() === 'a') automationsDrawer.value = true
  if (event.key.toLowerCase() === 'p') planningDrawer.value = true
  if (event.key.toLowerCase() === 'f') doModeDrawer.value = true
  if (event.key.toLowerCase() === 'g') gatekeeperDrawer.value = true
  if (event.key.toLowerCase() === 'i') openInspector()
  if (event.key === ',') settingsDrawer.value = true
  if (activeCardId.value && /^[1-9]$/.test(event.key)) { event.preventDefault(); toggleQuickLabel(event.key); return }
  if (!activeCardId.value && ['1', '2', '3', '4'].includes(event.key)) view.value = viewItems[Number(event.key) - 1].id
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); navigateCard(1) }
  if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); navigateCard(-1) }
  if (event.key === 'Enter' && board.selectedCardIds[0]) openCard(board.selectedCardIds[0])
  if (event.key === ']') moveSelectedCard(1)
  if (event.key === '[') moveSelectedCard(-1)
  if (event.key === 'Escape') { filterOpen.value = false; board.selectedCardIds = [] }
}
const onToast = (event) => showToast(event.detail)
const onVisibility = () => { if (document.visibilityState === 'hidden') board.persist() }
const onOnline = () => { board.flush(); showToast('Back online — flushing offline sync queue') }
const onPointerMove = (event) => collabState.value?.moveCursor(event.clientX, event.clientY)
const onOrientation = (event) => {
  if (sensors.motion.state !== 'active') return
  sensors.motionIntensity = Math.min(1, Math.max(0.08, Math.abs(event.gamma ?? 0) / 45))
}

onMounted(async () => {
  introTimer = setTimeout(skipIntro, 1500)
  await board.init()
  clearTimeout(introTimer)
  introTimer = setTimeout(skipIntro, 1200)
  if (route.params.boardId && board.state.boards[route.params.boardId]) board.setActiveBoard(route.params.boardId)
  const sharedCode = route.params.code ?? new URLSearchParams(window.location.search).get('share')
  if (sharedCode) {
    try {
      board.importDocument(remapSharedDocument(parseShareCode(sharedCode)))
      showToast('Shared board imported — welcome to FLOW-BOARDS')
      router.replace(`/board/${board.activeBoardId}`)
    } catch (error) { showToast(`Could not import board: ${error.message}`) }
  }
  if (new URLSearchParams(window.location.search).get('download') === '1') {
    intro.value = false
    clearTimeout(introTimer)
    downloadDrawer.value = true
  }
  collabState.value = createCollaboration(board)
  if (navigator.getGamepads) gamepadTimer = setInterval(pollGamepad, 90)
  if (window.Capacitor?.Plugins?.FlowFocus) {
    window.Capacitor.Plugins.FlowFocus.getStatus().then((status) => { if (status.apiLevel < 31) theme.setLowGpu(true) }).catch(() => {})
  }
  window.addEventListener('keydown', onKey)
  window.addEventListener('flow-toast', onToast)
  document.addEventListener('visibilitychange', onVisibility)
  window.addEventListener('online', onOnline)
  window.addEventListener('deviceorientation', onOrientation)
  window.addEventListener('pointermove', onPointerMove, { passive: true })
  dueTimer = setInterval(() => { board.evaluateDueSoon(); checkDueNotifications() }, 60_000)
  board.evaluateDueSoon(); checkDueNotifications()
  if (navigator.getBattery) {
    const battery = await navigator.getBattery().catch(() => null)
    if ((battery && !battery.charging && battery.level < 0.2) || navigator.hardwareConcurrency <= 4) theme.setLowGpu(true)
  } else if (navigator.hardwareConcurrency <= 4) theme.setLowGpu(true)
})
onBeforeUnmount(() => {
  clearTimeout(introTimer); clearTimeout(toastTimer); clearInterval(dueTimer); clearInterval(gamepadTimer); collabState.value?.stop()
  window.removeEventListener('keydown', onKey); window.removeEventListener('flow-toast', onToast)
  document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('online', onOnline); window.removeEventListener('deviceorientation', onOrientation); window.removeEventListener('pointermove', onPointerMove)
})
</script>

<template>
  <div class="flow-app" :class="{ 'phone-preview': settings.settings.phoneFrame, 'eco-mode': theme.effectiveTheme === 'eco', 'drawer-active': boardDrawer || settingsDrawer }">
    <PhoneFrame :active="settings.settings.phoneFrame"><GlassUnderlay :completion="board.metrics.completion" :background="board.currentBoard?.background || 'aurora'" />
    <GooeyFilter />
    <div v-if="intro" class="intro-screen" @pointerdown="skipIntro" @keydown="skipIntro" tabindex="0">
      <div class="intro-brand"><span class="brand-mark large"><i /><i /><i /></span><strong>FLOW-BOARDS</strong><small>Find your flow.</small></div>
      <div class="cards-shuffle"><i /><i /><i /><span>✦</span></div>
      <button class="intro-skip" @click="skipIntro">Tap anywhere to begin</button>
    </div>

    <div class="app-surface">
      <header class="topbar">
        <button class="brand" @click="boardDrawer = true" aria-label="Open workspace"><span class="brand-mark"><i /><i /><i /></span><span>FLOW<span>-BOARDS</span></span></button>
        <span class="topbar-divider" />
        <button class="breadcrumb" @click="boardDrawer = true"><span>Workspace</span><b>/</b><strong>{{ boardTitle }}</strong><span class="breadcrumb-arrow">⌄</span></button>
        <button class="save-indicator" :class="board.saveState" @click="syncDrawer = true" title="Open offline sync queue"><span />{{ saveLabel }}</button>
        <div class="topbar-spacer" />
        <button class="search-trigger" @click="filterOpen = !filterOpen"><span>⌕</span> Search <kbd>/</kbd></button>
        <PresenceBar :peers="collabState?.peers" />
        <RoleSwitcher />
        <ThemeSwitcher />
        <button class="icon-button notification-button" @click="gatekeeperDrawer = true" aria-label="Notifications"><span>♢</span><i /></button>
        <button v-if="role.can('inspector')" class="icon-button" @click="openInspector" aria-label="Open runtime inspector">⌘</button>
        <button class="profile-button" @click="settingsDrawer = true" aria-label="Open settings">YO</button>
      </header>

      <section class="quick-add-row">
        <NlQuickAdd :members="board.members" @create="addNaturalCard" />
        <div class="quick-add-meta"><span class="live-dot" /> Offline-first <span class="meta-separator">·</span> CRDT protected</div>
      </section>

      <main class="workspace">
        <div class="workspace-toolbar">
          <div class="view-tabs">
            <button v-for="item in viewItems" :key="item.id" class="view-tab" :class="{ active: view === item.id }" @click="view = item.id"><span>{{ item.icon }}</span>{{ item.label }}</button>
            <span class="toolbar-divider" />
            <button class="toolbar-button" :class="{ active: Boolean(board.filter.query || board.filter.member || board.filter.label || board.filter.priority || board.filter.due) }" @click="filterOpen = !filterOpen"><span>⌕</span> Filter</button>
            <button class="toolbar-button" @click="board.updateBoard({ starred: !board.currentBoard?.starred })"><span :class="{ starred: board.currentBoard?.starred }">☆</span>{{ board.currentBoard?.starred ? 'Starred' : 'Star' }}</button>
          </div>
          <div class="board-summary"><span><strong>{{ board.metrics.completion }}%</strong> complete</span><div class="summary-track"><i :style="{ width: `${board.metrics.completion}%` }" /></div><span v-if="board.metrics.overdue" class="overdue-count">{{ board.metrics.overdue }} overdue</span></div>
          <div v-if="board.selectedCardIds.length" class="bulk-bar"><strong>{{ board.selectedCardIds.length }} selected</strong><select v-model="bulkListId"><option v-for="list in board.lists" :key="list.id" :value="list.id">Move to {{ list.title }}</option></select><button class="text-button" @click="bulkMove">Move</button><button class="text-button" @click="bulkComplete">Complete</button><button class="text-button danger" @click="bulkDelete">Delete</button></div>
          <div class="toolbar-spacer" />
          <button class="secondary-button" @click="doModeDrawer = true"><span>◷</span> Focus</button>
          <button class="primary-button" @click="shareDrawer = true"><span>↗</span> Share board</button>
        </div>

        <div class="filter-popover-wrap">
          <div v-if="filterOpen" class="filter-popover glass-panel">
            <div class="filter-head"><strong>Filter cards</strong><button class="text-button" @click="Object.assign(board.filter, { query: '', member: '', label: '', priority: '', due: '', assignee: '' })">Clear all</button></div>
            <label class="filter-search"><span>⌕</span><input v-model="board.filter.query" placeholder="Search titles and descriptions" /></label>
            <div class="filter-grid"><label>Assignee<select v-model="board.filter.member"><option value="">Anyone</option><option v-for="member in board.members" :key="member.id" :value="member.id">{{ member.name }}</option><option value="unassigned">Unassigned</option></select></label><label>Priority<select v-model="board.filter.priority"><option value="">Any priority</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></select></label><label>Due<select v-model="board.filter.due"><option value="">Any time</option><option value="overdue">Overdue</option><option value="week">Next 7 days</option></select></label></div>
            <label class="filter-label">Labels</label><div class="filter-chips"><button v-for="label in board.currentBoard?.labels" :key="label.name" :style="{ '--label': label.color }" :class="{ selected: board.filter.label === label.name }" @click="board.filter.label = board.filter.label === label.name ? '' : label.name">#{{ label.name }}</button></div>
          </div>
        </div>

        <div v-for="cursor in collabState?.cursors" :key="cursor.actor" class="remote-cursor" :style="{ left: `${cursor.x}px`, top: `${cursor.y}px`, '--cursor': cursor.color }"><span>➤</span><b>{{ cursor.name }}</b></div>
        <BoardCanvas v-if="board.currentBoard && view === 'board'" :board="board.currentBoard" :lists="board.lists" :cards="board.boardCards" :members="board.members" :labels="board.currentBoard.labels" :selected-ids="board.selectedCardIds" :filter="board.filter" :card-templates="board.cardTemplates" @move-card="board.moveCard" @add-card="(listId, input) => board.addCard(listId, input)" @apply-template="board.applyCardTemplate" @add-list="board.addList()" @update-list="board.updateList" @archive-list="board.archiveList" @move-list="board.moveList" @open-card="openCard" @select-card="selectCard" @complete-card="(id) => { const card = board.cards.find((item) => item.id === id); board.updateCard(id, { completed: !card.completed }); sensors.pulse(); showToast(card.completed ? 'Card reopened' : 'Card completed') }" />
        <ListView v-else-if="board.currentBoard && view === 'list'" :cards="board.boardCards" :lists="board.lists" :members="board.members" :labels="board.currentBoard.labels" @open-card="openCard" @update-card="board.updateCard" @move-card="board.moveCard" />
        <CalendarView v-else-if="board.currentBoard && view === 'calendar'" :cards="board.boardCards" :members="board.members" :labels="board.currentBoard.labels" @open-card="openCard" @update-card="board.updateCard" @create-card="createCalendarCard" @export-ics="exportIcs" />
        <GanttView v-else-if="board.currentBoard && view === 'gantt'" :cards="board.boardCards" :members="board.members" :labels="board.currentBoard.labels" @open-card="openCard" @update-card="board.updateCard" @open-planning="showToast('Amber bars form the zero-float critical chain. Drag bars to reschedule; use the resize handle to change duration.')" />
        <div v-else class="empty-workspace"><span>▦</span><h2>Create your first board</h2><button class="primary-button" @click="board.createNewBoard()">New board</button></div>
      </main>

      <nav class="gooey-dock" aria-label="Workspace modules">
        <div class="gooey-bubble" />
        <ModuleOrb label="Boards" icon="board" :active="boardDrawer" shortcut="B" @click="boardDrawer = true" />
        <ModuleOrb label="Views" icon="views" :active="viewsDrawer" shortcut="V" @click="viewsDrawer = true" />
        <ModuleOrb label="Automations" icon="automation" :active="automationsDrawer" shortcut="A" @click="automationsDrawer = true" />
        <ModuleOrb label="Planning" icon="planning" :active="planningDrawer" shortcut="P" @click="planningDrawer = true" />
        <ModuleOrb label="Do-Mode" icon="focus" :active="doModeDrawer || Boolean(focusCard)" shortcut="F" @click="doModeDrawer = true" />
        <span class="dock-divider" />
        <ModuleOrb label="Studio" icon="settings" @click="settingsDrawer = true" />
      </nav>
      <div class="workspace-footer"><span>FLOW-BOARDS // v1.0.0</span><span>Unlimited boards · Offline-ready · 0.0% TypeScript</span></div>
    </div>
    </PhoneFrame>
  </div>

  <CardDetail :model-value="Boolean(activeCard)" @update:model-value="activeCardId = $event ? activeCardId : null" :card="activeCard" :lists="board.lists" :members="board.members" :labels="board.currentBoard?.labels || []" :cards="board.boardCards" :boards="board.boards" @update="updateCard" @copy-card="copyAcross" @move-card="moveAcross" @save-template="(id) => { const card = board.cards.find((item) => item.id === id); if (card) { board.saveCardTemplate(card); showToast('Card template saved') } }" @delete="(id) => { board.deleteCard(id); activeCardId = null; showToast('Card deleted') }" @focus="startFocus" @toast="showToast" />
  <DrawerBoard v-model="boardDrawer" @toast="showToast" />
  <DrawerShare v-model="shareDrawer" @toast="showToast" />
  <DrawerSettings v-model="settingsDrawer" @open-gatekeeper="settingsDrawer = false; gatekeeperDrawer = true" @open-download="settingsDrawer = false; downloadDrawer = true" />
  <GatekeeperDrawer v-model="gatekeeperDrawer" @toast="showToast" @create-card="addNaturalCard" @gamepad-action="gamepadAction" />
  <DownloadHub v-model="downloadDrawer" @toast="showToast" />
  <RuntimeInspector v-model="inspectorOpen" @toast="showToast" />
  <SyncQueuePanel v-model="syncDrawer" @toast="showToast" />
  <CommandPalette v-model="commandPalette" @action="commandAction" />
  <DrawerViews v-model="viewsDrawer" :active="view" @select="view = $event" />
  <DrawerAutomations v-model="automationsDrawer" @toast="showToast" />
  <DrawerPlanning v-model="planningDrawer" @toast="showToast" @open-card="(id) => { planningDrawer.value = false; openCard(id) }" />
  <DrawerDoMode v-model="doModeDrawer" @start="startFocus" @open-card="openCard" />
  <FocusTimer :model-value="Boolean(focusCard)" :card="focusCard" @update:model-value="focusCardId = $event ? focusCardId : null" @log="logFocus" @toast="showToast" />
  <transition name="toast"><div v-if="toastMessage" class="toast-message"><span>✦</span>{{ toastMessage }}</div></transition>
  <button v-if="settings.settings.phoneFrame" class="phone-close" aria-label="Close phone preview" @click="settings.settings.phoneFrame = false">×</button>
</template>
