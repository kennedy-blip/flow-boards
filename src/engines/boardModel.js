import { addDays, formatDate } from './taskIntelligenceMirror.js'

export const uid = (prefix = 'id') => `${prefix}_${crypto.randomUUID().replaceAll('-', '').slice(0, 16)}`

export function createCard(listId, input = {}) {
  const now = new Date().toISOString()
  return {
    id: input.id ?? uid('card'), listId, title: input.title ?? 'Untitled card',
    description: input.description ?? '', members: input.members ?? [], labels: input.labels ?? [],
    dueDate: input.dueDate ?? null, startDate: input.startDate ?? null,
    estimateHours: input.estimateHours ?? null, priority: input.priority ?? 'medium',
    checklist: input.checklist ?? [], attachments: input.attachments ?? [], comments: input.comments ?? [],
    cover: input.cover ?? null, dependencies: input.dependencies ?? [], completed: input.completed ?? false,
    recurrence: input.recurrence ?? null, createdAt: input.createdAt ?? now, updatedAt: input.updatedAt ?? now,
    order: input.order ?? 0, ...input
  }
}

export function createList(boardId, input = {}) {
  return {
    id: input.id ?? uid('list'), boardId, title: input.title ?? 'New list',
    archived: input.archived ?? false, accent: input.accent ?? null,
    createdAt: input.createdAt ?? new Date().toISOString(), ...input
  }
}

export function createBoard(input = {}) {
  const now = new Date().toISOString()
  return {
    id: input.id ?? uid('board'), title: input.title ?? 'My Project',
    description: input.description ?? '', accent: input.accent ?? '#8b7cff',
    background: input.background ?? 'aurora', starred: input.starred ?? false,
    guests: input.guests ?? [], members: input.members ?? [], labels: input.labels ?? [
      { name: 'urgent', color: '#ff6b81' }, { name: 'design', color: '#a78bfa' },
      { name: 'engineering', color: '#59d8ff' }, { name: 'high', color: '#ffb85c' }
    ],
    createdAt: input.createdAt ?? now, updatedAt: input.updatedAt ?? now, deleted: false
  }
}

export function createStarterDocument(now = new Date()) {
  const board = createBoard({
    id: 'board_my_project', title: 'My Project', description: 'A calm place to move meaningful work forward.',
    accent: '#8b7cff', background: 'aurora', starred: true,
    members: [
      { id: 'member_maya', name: 'Maya Chen', initials: 'MC', color: '#ffb38a', skills: ['design', 'research'], capacityPerDay: 6 },
      { id: 'member_ana', name: 'Ana Silva', initials: 'AS', color: '#79d9ff', skills: ['engineering'], capacityPerDay: 7 },
      { id: 'member_noah', name: 'Noah Williams', initials: 'NW', color: '#a7e88b', skills: ['product', 'research'], capacityPerDay: 5 }
    ]
  })
  const lists = [
    createList(board.id, { id: 'list_todo', title: 'To Do', accent: '#9c8cff' }),
    createList(board.id, { id: 'list_doing', title: 'Doing', accent: '#ffbf69' }),
    createList(board.id, { id: 'list_done', title: 'Done', accent: '#52d6a3' })
  ]
  const cards = [
    createCard('list_todo', {
      id: 'card_onboarding', title: 'Shape the onboarding flow', description: 'Map the first-run experience and turn it into a clear, welcoming journey.',
      members: ['member_maya'], labels: ['design', 'high'], dueDate: formatDate(addDays(now, 2)), startDate: formatDate(now),
      estimateHours: 6, priority: 'high', cover: { type: 'gradient', value: 'violet' },
      checklist: [{ id: 'cl_1', title: 'Collect inspiration', done: true }, { id: 'cl_2', title: 'Sketch three directions', done: false }, { id: 'cl_3', title: 'Review with team', done: false }],
      comments: [{ id: 'comment_1', author: 'Maya Chen', text: 'I’ll bring the first sketches to our next review.', createdAt: now.toISOString() }]
    }),
    createCard('list_doing', {
      id: 'card_components', title: 'Build the component library', description: 'Create the reusable primitives with accessible states and motion tokens.',
      members: ['member_ana'], labels: ['engineering'], dueDate: formatDate(addDays(now, 4)), startDate: formatDate(addDays(now, 1)),
      estimateHours: 10, priority: 'medium', cover: { type: 'gradient', value: 'blue' },
      checklist: [{ id: 'cl_4', title: 'Buttons and inputs', done: true }, { id: 'cl_5', title: 'Cards and drawers', done: false }]
    }),
    createCard('list_done', {
      id: 'card_release', title: 'Ship the first release', description: 'Release checklist, store assets, and a little celebration.',
      members: ['member_noah'], labels: ['high'], dueDate: formatDate(addDays(now, -1)), startDate: formatDate(addDays(now, -3)),
      estimateHours: 3, priority: 'high', completed: true, cover: { type: 'gradient', value: 'mint' },
      checklist: [{ id: 'cl_6', title: 'QA smoke test', done: true }, { id: 'cl_7', title: 'Publish release notes', done: true }]
    })
  ]
  return { boards: { [board.id]: board }, lists: Object.fromEntries(lists.map((list) => [list.id, list])), cards: Object.fromEntries(cards.map((card) => [card.id, card])), sequences: {}, meta: { createdAt: now.toISOString(), title: 'FLOW-BOARDS' } }
}

export function cardProgress(card) {
  if (!card.checklist?.length) return card.completed ? 100 : 0
  return Math.round((card.checklist.filter((item) => item.done).length / card.checklist.length) * 100)
}

export function boardMetrics(board, lists, cards) {
  const boardLists = lists.filter((list) => list.boardId === board.id && !list.archived)
  const listIds = new Set(boardLists.map((list) => list.id))
  const boardCards = cards.filter((card) => listIds.has(card.listId))
  const doneIds = new Set(boardLists.filter((list) => /done|complete|shipped/i.test(list.title)).map((list) => list.id))
  const done = boardCards.filter((card) => card.completed || doneIds.has(card.listId)).length
  return {
    total: boardCards.length,
    done,
    completion: boardCards.length ? Math.round((done / boardCards.length) * 100) : 0,
    overdue: boardCards.filter((card) => card.dueDate && new Date(card.dueDate) < new Date(new Date().toDateString()) && !card.completed).length,
    doing: boardCards.filter((card) => /doing|progress/i.test(lists.find((list) => list.id === card.listId)?.title ?? '')).length
  }
}

export function filterCards(cards, filters = {}) {
  const query = String(filters.query ?? '').trim().toLowerCase()
  return cards.filter((card) => {
    if (query && !`${card.title} ${card.description}`.toLowerCase().includes(query)) return false
    if (filters.member && !(card.members ?? []).includes(filters.member)) return false
    if (filters.label && !(card.labels ?? []).includes(filters.label)) return false
    if (filters.priority && card.priority !== filters.priority) return false
    if (filters.due === 'overdue' && (!card.dueDate || new Date(card.dueDate) >= new Date(new Date().toDateString()))) return false
    if (filters.due === 'week') {
      const due = card.dueDate ? new Date(card.dueDate) : null
      const limit = new Date(Date.now() + 7 * 86_400_000)
      if (!due || due > limit) return false
    }
    if (filters.assignee === 'unassigned' && card.members?.length) return false
    return true
  })
}
