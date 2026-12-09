import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { CRDT, createCRDTFromDocument } from '../engines/crdtSync.js'
import { boardMetrics, createBoard, createCard, createList, createStarterDocument, uid } from '../engines/boardModel.js'
import { runAutomations } from '../engines/automationMirror.js'
import { idb, loadWorkspace, persistWorkspace } from '../db/idb.js'
import { STORES } from '../db/schema.js'
import { enqueueSync, flushSyncQueue, getSyncQueue } from '../db/syncQueue.js'
import { useRoleStore } from './role.js'

const LOCAL_KEY = 'flow-boards-workspace-v1'
const rankCompare = (a, b) => a.rank === b.rank ? 0 : BigInt(a.rank) < BigInt(b.rank) ? -1 : 1

function ordered(state, sequenceId, collection, parentField, parentId) {
  return (state.sequences?.[sequenceId] ?? [])
    .filter((entry) => !entry.deleted && state[collection]?.[entry.id] && !state[collection][entry.id].deleted)
    .filter((entry) => !parentField || state[collection][entry.id][parentField] === parentId)
    .sort((a, b) => rankCompare(a, b) || a.id.localeCompare(b.id))
    .map((entry) => state[collection][entry.id])
}

export const useBoardStore = defineStore('board', () => {
  const role = useRoleStore()
  const crdt = shallowRef(null)
  const state = reactive({ boards: {}, lists: {}, cards: {}, sequences: {}, meta: {} })
  const ready = ref(false)
  const activeBoardId = ref(localStorage.getItem('flow-active-board') ?? 'board_my_project')
  const revision = ref(0)
  const saveState = ref('saved')
  const syncState = ref('local')
  const syncQueue = ref([])
  const rules = ref([])
  const ruleRuns = ref([])
  const focusSessions = ref([])
  const cardTemplates = ref(JSON.parse(localStorage.getItem('flow-card-templates') ?? '[]'))
  const dueRuleRuns = new Set()
  const filter = reactive({ query: '', member: '', label: '', priority: '', due: '', assignee: '' })
  const selectedCardIds = ref([])
  let saveTimer
  let queueTimer
  let queuedOperations = []
  let lastOperationCount = 0

  const currentBoard = computed(() => state.boards[activeBoardId.value] ?? Object.values(state.boards).find((board) => !board.deleted))
  const boards = computed(() => Object.values(state.boards).filter((board) => !board.deleted))
  const lists = computed(() => currentBoard.value ? ordered(state, `board:${currentBoard.value.id}`, 'lists', 'boardId', currentBoard.value.id) : [])
  const cards = computed(() => Object.values(state.cards).filter((card) => !card.deleted))
  const boardCards = computed(() => {
    const ids = new Set(lists.value.map((list) => list.id))
    return cards.value.filter((card) => ids.has(card.listId))
  })
  const metrics = computed(() => currentBoard.value ? boardMetrics(currentBoard.value, lists.value, boardCards.value) : { total: 0, done: 0, completion: 0, overdue: 0, doing: 0 })
  const members = computed(() => currentBoard.value?.members ?? [])
  const activities = computed(() => currentBoard.value?.activity ?? [])
  const activeRules = computed(() => role.can('automations') ? rules.value.filter((rule) => rule.enabled) : [])

  const refresh = () => {
    if (!crdt.value) return
    for (const key of ['boards', 'lists', 'cards', 'sequences', 'meta']) state[key] = structuredClone(crdt.value.state[key] ?? {})
  }

  const setCrdt = (next) => {
    crdt.value = next
    lastOperationCount = next.operations.length
    refresh()
    if (!state.boards[activeBoardId.value]) activeBoardId.value = Object.keys(state.boards).find((id) => !state.boards[id].deleted) ?? null
    ready.value = true
    revision.value += 1
  }

  const activity = (text, cardId = null) => {
    const board = currentBoard.value
    if (!board) return
    const entry = { id: uid('activity'), text, cardId, actor: 'You', createdAt: new Date().toISOString() }
    crdt.value.setField('boards', board.id, 'activity', [entry, ...(board.activity ?? [])].slice(0, 80))
  }

  const afterMutation = (message, event = null, card = null) => {
    refresh()
    revision.value += 1
    if (message) activity(message, card?.id)
    queuedOperations = [...queuedOperations, ...crdt.value.operations.slice(lastOperationCount)]
    lastOperationCount = crdt.value.operations.length
    scheduleSave()
    scheduleQueue()
    if (event && card && activeRules.value.length) recordAutomation(card, event)
  }


  const recordAutomation = (card, event, extra = {}) => {
    if (!activeRules.value.length) return null
    const result = runAutomations(activeRules.value, { card, event, now: new Date(), actor: 'You', ...extra })
    if (!result.changed) return result
    for (const [key, value] of Object.entries(result.card)) {
      if (key !== 'id' && key !== 'listId') crdt.value.setField('cards', card.id, key, value)
    }
    if (result.card.listId !== card.listId) crdt.value.moveCard(card.id, result.card.listId)
    for (const log of result.logs) {
      ruleRuns.value.unshift(log)
      activity(`Automation “${log.ruleName}” ran`, card.id)
      const rule = rules.value.find((item) => item.id === log.ruleId)
      if (rule) { rule.runCount = (rule.runCount ?? 0) + 1; rule.lastRunAt = log.createdAt }
    }
    ruleRuns.value = ruleRuns.value.slice(0, 100)
    refresh()
    queuedOperations = [...queuedOperations, ...crdt.value.operations.slice(lastOperationCount)]
    lastOperationCount = crdt.value.operations.length
    saveRules()
    scheduleSave()
    scheduleQueue()
    revision.value += 1
    return result
  }

  const evaluateDueSoon = () => {
    const now = new Date()
    for (const card of cards.value) {
      if (!card.dueDate) continue
      const days = (new Date(card.dueDate).getTime() - now.getTime()) / 86_400_000
      if (days < -1 || days > 3) continue
      for (const rule of activeRules.value.filter((item) => item.trigger.type === 'card.dueSoon')) {
        const key = `${rule.id}:${card.id}:${card.dueDate}`
        if (dueRuleRuns.has(key)) continue
        const result = recordAutomation(card, 'card.dueSoon', { now })
        if (result?.firedRuleIds.includes(rule.id)) dueRuleRuns.add(key)
      }
    }
  }

  const scheduleSave = () => {
    saveState.value = 'saving'
    clearTimeout(saveTimer)
    saveTimer = setTimeout(persist, 280)
  }

  const scheduleQueue = () => {
    clearTimeout(queueTimer)
    queueTimer = setTimeout(async () => {
      if (!queuedOperations.length) return
      const operations = queuedOperations
      queuedOperations = []
      await enqueueSync('crdt.apply', { operations, boardId: activeBoardId.value }).catch(() => { queuedOperations = [...operations, ...queuedOperations] })
      focusSessions.value = await idb.getAll(STORES.FOCUS).catch(() => [])
      syncQueue.value = await getSyncQueue().catch(() => [])
    }, 900)
  }

  const persist = async () => {
    if (!crdt.value) return
    const snapshot = { ...crdt.value.snapshot(), savedAt: new Date().toISOString() }
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(snapshot)) } catch { /* private mode can still use IndexedDB */ }
    try {
      await persistWorkspace(snapshot)
      saveState.value = 'saved'
    } catch {
      saveState.value = 'local-only'
    }
  }

  const init = async () => {
    let snapshot = null
    try { snapshot = JSON.parse(localStorage.getItem(LOCAL_KEY) ?? 'null') } catch { /* fresh vault */ }
    if (snapshot?.state) setCrdt(CRDT.fromSnapshot(snapshot, `device_${Math.random().toString(36).slice(2, 8)}`))
    else setCrdt(createCRDTFromDocument(`device_${Math.random().toString(36).slice(2, 8)}`, createStarterDocument()))

    try {
      const stored = await loadWorkspace()
      if (stored?.state && (!snapshot?.savedAt || stored.savedAt > snapshot.savedAt)) {
        setCrdt(CRDT.fromSnapshot(stored, `device_${Math.random().toString(36).slice(2, 8)}`))
      }
      const storedRules = await idb.get(STORES.AUTOMATIONS, 'workspace')
      if (storedRules?.rules) rules.value = storedRules.rules
      if (storedRules?.runs) ruleRuns.value = storedRules.runs
      focusSessions.value = await idb.getAll(STORES.FOCUS).catch(() => [])
      syncQueue.value = await getSyncQueue()
      if (syncQueue.value.length) syncState.value = 'queued'
    } catch {
      saveState.value = 'local-only'
    }
    await persist()
  }

  const mergeRemoteOperations = (operations) => {
    if (!crdt.value || !operations?.length) return false
    const changed = crdt.value.merge(operations)
    if (changed) { refresh(); revision.value += 1; persist() }
    return changed
  }

  const importDocument = (document) => {
    const imported = createCRDTFromDocument(`import_${Math.random().toString(36).slice(2, 7)}`, document)
    for (const operation of imported.operations) crdt.value.ingest(operation)
    refresh()
    afterMutation('Imported a shared board')
    const boardId = Object.keys(document.boards)[0]
    if (boardId) setActiveBoard(boardId)
    return boardId
  }

  const setActiveBoard = (id) => {
    activeBoardId.value = id
    localStorage.setItem('flow-active-board', id)
    filter.query = ''
  }

  const createNewBoard = (input = {}) => {
    const board = createBoard(input)
    crdt.value.createBoard(board)
    const firstList = createList(board.id, { title: 'To Do' })
    const secondList = createList(board.id, { title: 'Doing' })
    const thirdList = createList(board.id, { title: 'Done' })
    crdt.value.createList(firstList)
    crdt.value.createList(secondList)
    crdt.value.createList(thirdList)
    afterMutation(`Created board “${board.title}”`)
    setActiveBoard(board.id)
    return board
  }

  const updateBoard = (patch) => {
    if (!currentBoard.value) return
    crdt.value.patch('boards', currentBoard.value.id, patch)
    afterMutation('Updated board settings')
  }

  const addList = (title = 'New list', afterId = null) => {
    if (!currentBoard.value) return
    const list = createList(currentBoard.value.id, { title })
    crdt.value.createList(list, afterId)
    afterMutation(`Added list “${title}”`)
    return list
  }

  const updateList = (id, patch) => {
    crdt.value.patch('lists', id, patch)
    afterMutation(`Updated list “${patch.title ?? ''}”`.trim())
  }

  const archiveList = (id) => {
    crdt.value.setField('lists', id, 'archived', true)
    afterMutation('Archived a list')
  }

  const restoreList = (id) => {
    crdt.value.setField('lists', id, 'archived', false)
    afterMutation('Restored a list')
  }

  const moveList = (id, afterId = null) => {
    if (!currentBoard.value) return
    crdt.value.moveList(id, currentBoard.value.id, afterId)
    afterMutation('Reordered lists')
  }

  const deleteList = (id) => {
    const list = crdt.value.getList(id)
    if (!list) return
    crdt.value.delete('lists', id)
    afterMutation(`Deleted list “${list.title}”`)
  }

  const addCard = (listId, input = {}, afterId = null) => {
    const card = createCard(listId, input)
    crdt.value.createCard(listId, card, afterId)
    afterMutation(`Added card “${card.title}”`, 'card.created', card)
    return card
  }

  const updateCard = (id, patch) => {
    const card = crdt.value.getCard(id)
    if (!card) return
    crdt.value.setField('cards', id, 'activity', [{ id: uid('activity'), text: `Updated “${patch.title ?? card.title}”`, actor: 'You', createdAt: new Date().toISOString() }, ...(card.activity ?? [])].slice(0, 50))
    for (const [key, value] of Object.entries(patch)) {
      if (key !== 'id' && key !== 'listId') crdt.value.setField('cards', id, key, value)
    }
    const addedLabel = (patch.labels ?? []).find((label) => !(card.labels ?? []).includes(label))
    afterMutation(`Updated “${patch.title ?? card.title}”`, addedLabel ? 'label.added' : null, { ...card, ...patch })
  }

  const moveCard = (cardId, toListId, afterId = null) => {
    const card = crdt.value.getCard(cardId)
    if (!card || card.listId === toListId && afterId == null) return
    crdt.value.moveCard(cardId, toListId, afterId)
    crdt.value.setField('cards', cardId, 'activity', [{ id: uid('activity'), text: 'Moved to another list', actor: 'You', createdAt: new Date().toISOString() }, ...(card.activity ?? [])].slice(0, 50))
    const moved = crdt.value.getCard(cardId)
    const targetList = crdt.value.getList(toListId)
    afterMutation(`Moved “${moved.title}” to ${targetList?.title ?? 'another list'}`, 'card.moved', moved)
  }

  const copyCard = (cardId, toBoardId, toListId) => {
    const source = crdt.value.getCard(cardId)
    if (!source) return
    const copy = createCard(toListId, { ...structuredClone(source), id: uid('card'), comments: [], createdAt: new Date().toISOString() })
    crdt.value.createCard(toListId, copy)
    afterMutation(`Copied “${source.title}”`, 'card.created', copy)
    return copy
  }

  const deleteCard = (id) => {
    const card = crdt.value.getCard(id)
    if (!card) return
    crdt.value.delete('cards', id)
    selectedCardIds.value = selectedCardIds.value.filter((cardId) => cardId !== id)
    afterMutation(`Deleted “${card.title}”`)
  }

  const toggleChecklistItem = (cardId, itemId) => {
    const card = crdt.value.getCard(cardId)
    if (!card) return
    const checklist = (card.checklist ?? []).map((item) => item.id === itemId ? { ...item, done: !item.done } : item)
    updateCard(cardId, { checklist })
    if (checklist.length && checklist.every((item) => item.done)) recordAutomation({ ...card, checklist }, 'checklist.completed')
  }

  const addChecklistItem = (cardId, title) => {
    const card = crdt.value.getCard(cardId)
    if (!card || !title.trim()) return
    updateCard(cardId, { checklist: [...(card.checklist ?? []), { id: uid('check'), title: title.trim(), done: false }] })
  }

  const removeChecklistItem = (cardId, itemId) => {
    const card = crdt.value.getCard(cardId)
    if (!card) return
    updateCard(cardId, { checklist: (card.checklist ?? []).filter((item) => item.id !== itemId) })
  }

  const addComment = (cardId, text, author = 'You') => {
    const card = crdt.value.getCard(cardId)
    if (!card || !text.trim()) return
    updateCard(cardId, { comments: [...(card.comments ?? []), { id: uid('comment'), author, text: text.trim(), createdAt: new Date().toISOString() }] })
  }

  const addAttachment = (cardId, file) => {
    const card = crdt.value.getCard(cardId)
    if (!card || !file) return
    const reader = new FileReader()
    reader.onload = () => updateCard(cardId, { attachments: [...(card.attachments ?? []), { id: uid('file'), name: file.name, type: file.type, size: file.size, dataUrl: reader.result, createdAt: new Date().toISOString() }] })
    reader.readAsDataURL(file)
  }

  const removeAttachment = (cardId, attachmentId) => {
    const card = crdt.value.getCard(cardId)
    if (!card) return
    updateCard(cardId, { attachments: (card.attachments ?? []).filter((file) => file.id !== attachmentId) })
  }

  const addFocusSession = async (cardId, session) => {
    const card = crdt.value.getCard(cardId)
    if (!card) return
    const log = { id: uid('focus'), ...session, createdAt: new Date().toISOString() }
    updateCard(cardId, { timeLogs: [...(card.timeLogs ?? []), log] })
    focusSessions.value.unshift({ ...log, cardId })
    try { await idb.put(STORES.FOCUS, { ...log, cardId }) } catch { /* card time log is already durable in the workspace */ }
  }

  const saveCardTemplate = (card) => {
    const template = { id: uid('template'), name: card.title, data: { ...JSON.parse(JSON.stringify(card)), id: undefined, listId: undefined, comments: [], attachments: [], createdAt: undefined, updatedAt: undefined }, createdAt: new Date().toISOString() }
    cardTemplates.value.push(template)
    localStorage.setItem('flow-card-templates', JSON.stringify(cardTemplates.value))
    return template
  }
  const applyCardTemplate = (listId, templateId) => {
    const template = cardTemplates.value.find((item) => item.id === templateId)
    if (!template) return null
    const card = addCard(listId, { ...structuredClone(template.data), title: template.name })
    showTemplateToast?.(card.title)
    return card
  }
  let showTemplateToast = null
  const setTemplateToast = (callback) => { showTemplateToast = callback }

  const addRule = (rule) => {
    rules.value.push(rule)
    saveRules()
  }
  const updateRule = (id, patch) => {
    rules.value = rules.value.map((rule) => rule.id === id ? { ...rule, ...patch } : rule)
    saveRules()
  }
  const deleteRule = (id) => { rules.value = rules.value.filter((rule) => rule.id !== id); saveRules() }
  const saveRules = async () => {
    try { await idb.put(STORES.AUTOMATIONS, { id: 'workspace', rules: rules.value, runs: ruleRuns.value, savedAt: new Date().toISOString() }) } catch { /* memory remains authoritative for this tab */ }
  }

  const flush = async () => {
    syncState.value = 'syncing'
    const result = await flushSyncQueue().catch(() => ({ flushed: 0, remaining: syncQueue.value, offline: true }))
    syncQueue.value = result.remaining ?? []
    syncState.value = result.offline ? 'offline' : syncQueue.value.length ? 'queued' : 'synced'
    return result
  }

  const refreshSyncQueue = async () => { syncQueue.value = await getSyncQueue().catch(() => []) }

  watch(revision, () => { if (ready.value) scheduleSave() })

  return {
    crdt, state, ready, activeBoardId, revision, saveState, syncState, syncQueue, rules, filter, selectedCardIds,
    currentBoard, boards, lists, cards, boardCards, metrics, members, activities, activeRules,
    init, persist, refresh, mergeRemoteOperations, importDocument, setActiveBoard, createNewBoard, updateBoard,
    addList, updateList, deleteList, archiveList, restoreList, moveList,
    addCard, updateCard, moveCard, copyCard, deleteCard,
    toggleChecklistItem, addChecklistItem, removeChecklistItem, addComment, addAttachment, removeAttachment,
    addFocusSession, focusSessions, cardTemplates, saveCardTemplate, applyCardTemplate, setTemplateToast, addRule, updateRule, deleteRule, ruleRuns, recordAutomation, evaluateDueSoon, flush, refreshSyncQueue
  }
})
