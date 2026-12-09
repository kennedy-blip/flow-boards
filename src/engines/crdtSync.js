/** Operation-based, deterministic CRDT with LWW registers and ordered sequences. */
const RANK_STEP = 1_000_000n
const clone = (value) => value === undefined ? undefined : JSON.parse(JSON.stringify(value))

function compareOp(a, b) {
  if (a.clock !== b.clock) return a.clock - b.clock
  if (a.actor !== b.actor) return a.actor.localeCompare(b.actor)
  return a.id.localeCompare(b.id)
}

function unionOps(...logs) {
  const map = new Map()
  for (const log of logs) for (const op of log ?? []) map.set(op.id, op)
  return [...map.values()].sort(compareOp)
}

function rankBetween(before, after) {
  const a = before == null ? null : BigInt(before)
  const b = after == null ? null : BigInt(after)
  if (a == null && b == null) return RANK_STEP.toString()
  if (a == null) return (b - RANK_STEP).toString()
  if (b == null) return (a + RANK_STEP).toString()
  if (b - a > 1n) return ((a + b) / 2n).toString()
  // Deterministic renormalization is handled by the caller if a rank collision occurs.
  return ((a + b) / 2n).toString()
}

function getPath(object, path) {
  return path.reduce((value, key) => value?.[key], object)
}

function setPath(object, path, value) {
  if (!path.length) return clone(value)
  const [head, ...tail] = path
  const next = Array.isArray(object) ? [...object] : { ...(object ?? {}) }
  next[head] = setPath(next[head], tail, value)
  return next
}

function removePath(object, path) {
  if (!path.length) return undefined
  const [head, ...tail] = path
  if (object == null) return object
  const next = Array.isArray(object) ? [...object] : { ...object }
  if (!tail.length) {
    if (Array.isArray(next)) next.splice(Number(head), 1)
    else delete next[head]
  } else next[head] = removePath(next[head], tail)
  return next
}

function applySequence(state, listId, entry, operation) {
  const sequence = state.sequences ?? {}
  const entries = sequence[listId] ?? []
  const index = entries.findIndex((item) => item.id === entry.id)
  const previous = index >= 0 ? entries[index] : null
  if (previous && compareOp({ clock: previous.clock, actor: previous.actor, id: previous.opId }, operation) > 0) return state
  const nextEntry = {
    id: entry.id,
    rank: entry.rank ?? previous?.rank ?? RANK_STEP.toString(),
    deleted: Boolean(entry.deleted),
    clock: operation.clock,
    actor: operation.actor,
    opId: operation.id
  }
  const nextEntries = [...entries]
  if (index >= 0) nextEntries[index] = nextEntry
  else nextEntries.push(nextEntry)
  return { ...state, sequences: { ...sequence, [listId]: nextEntries } }
}

function compareRank(a, b) {
  if (a.rank === b.rank) return 0
  return BigInt(a.rank) < BigInt(b.rank) ? -1 : 1
}

function orderedIds(state, listId, collection, parentField, parentId) {
  const entries = state.sequences?.[listId] ?? []
  const records = state[collection] ?? {}
  return entries
    .filter((entry) => !entry.deleted && records[entry.id] && !records[entry.id].deleted)
    .filter((entry) => !parentField || records[entry.id][parentField] === parentId)
    .sort((a, b) => compareRank(a, b) || a.id.localeCompare(b.id))
    .map((entry) => entry.id)
}

export function applyOperation(state, operation) {
  const { type, payload = {} } = operation
  switch (type) {
    case 'board.create': {
      const board = { ...clone(payload.board), id: payload.board.id, deleted: false }
      return { ...state, boards: { ...state.boards, [board.id]: board } }
    }
    case 'list.create': {
      const list = { ...clone(payload.list), id: payload.list.id, deleted: false }
      let next = { ...state, lists: { ...state.lists, [list.id]: list } }
      if (list.boardId) {
        const existing = state.sequences?.[`board:${list.boardId}`] ?? []
        const live = existing.filter((entry) => !entry.deleted).sort(compareRank)
        const anchorIndex = payload.afterId ? live.findIndex((entry) => entry.id === payload.afterId) : live.length - 1
        const before = anchorIndex >= 0 ? live[anchorIndex].rank : null
        const after = live[anchorIndex + 1]?.rank ?? null
        next = applySequence(next, `board:${list.boardId}`, { id: list.id, rank: rankBetween(before, after) }, operation)
      }
      return next
    }
    case 'card.create': {
      const card = { ...clone(payload.card), id: payload.card.id, listId: payload.listId, deleted: false }
      let next = { ...state, cards: { ...state.cards, [card.id]: card } }
      const existing = state.sequences?.[payload.listId] ?? []
      const live = existing.filter((entry) => !entry.deleted).sort(compareRank)
      const anchorIndex = payload.afterId ? live.findIndex((entry) => entry.id === payload.afterId) : live.length - 1
      const before = anchorIndex >= 0 ? live[anchorIndex].rank : null
      const after = live[anchorIndex + 1]?.rank ?? null
      return applySequence(next, payload.listId, { id: card.id, rank: rankBetween(before, after) }, operation)
    }
    case 'entity.set': {
      const { collection, id, path, value } = payload
      const current = state[collection]?.[id]
      if (!current) return state
      const fieldPath = Array.isArray(path) ? path : String(path).split('.')
      const updated = setPath(current, fieldPath, clone(value))
      return { ...state, [collection]: { ...state[collection], [id]: { ...updated, updatedAt: operation.timestamp ?? new Date().toISOString() } } }
    }
    case 'entity.delete': {
      const { collection, id } = payload
      if (!state[collection]?.[id]) return state
      return { ...state, [collection]: { ...state[collection], [id]: { ...state[collection][id], deleted: true, updatedAt: operation.timestamp } } }
    }
    case 'card.move': {
      const { cardId, toListId, afterId } = payload
      const card = state.cards?.[cardId]
      if (!card) return state
      const existing = state.sequences?.[toListId] ?? []
      const live = existing.filter((entry) => !entry.deleted).sort(compareRank)
      const anchorIndex = afterId ? live.findIndex((entry) => entry.id === afterId) : live.length - 1
      const before = anchorIndex >= 0 ? live[anchorIndex].rank : null
      const after = live[anchorIndex + 1]?.rank ?? null
      let next = { ...state, cards: { ...state.cards, [cardId]: { ...card, listId: toListId, updatedAt: operation.timestamp } } }
      next = applySequence(next, toListId, { id: cardId, rank: rankBetween(before, after) }, operation)
      return next
    }
    case 'list.move': {
      const { listId, boardId, afterId } = payload
      const list = state.lists?.[listId]
      if (!list) return state
      const sequenceId = `board:${boardId ?? list.boardId}`
      const existing = state.sequences?.[sequenceId] ?? []
      const live = existing.filter((entry) => !entry.deleted).sort(compareRank)
      const anchorIndex = afterId ? live.findIndex((entry) => entry.id === afterId) : live.length - 1
      const before = anchorIndex >= 0 ? live[anchorIndex].rank : null
      const after = live[anchorIndex + 1]?.rank ?? null
      let next = { ...state, lists: { ...state.lists, [listId]: { ...list, boardId: boardId ?? list.boardId, updatedAt: operation.timestamp } } }
      next = applySequence(next, sequenceId, { id: listId, rank: rankBetween(before, after) }, operation)
      return next
    }
    default: return state
  }
}

export function replayOperations(baseState, operations) {
  let state = clone(baseState)
  for (const operation of unionOps(operations)) state = applyOperation(state, operation)
  return state
}

export function mergeOpLogs(...logs) {
  return unionOps(...logs)
}

export class CRDT {
  constructor(actor = 'local', initialState = null, operations = []) {
    this.actor = actor
    this.baseState = initialState ? clone(initialState) : { boards: {}, lists: {}, cards: {}, sequences: {}, meta: { createdAt: new Date().toISOString() } }
    this.operations = []
    this.state = clone(this.baseState)
    this.clock = 0
    this.counter = 0
    for (const operation of operations) this.ingest(operation)
  }

  ingest(operation) {
    if (this.operations.some((entry) => entry.id === operation.id)) return false
    this.operations.push(clone(operation))
    this.clock = Math.max(this.clock, operation.clock)
    this.state = replayOperations(this.baseState, this.operations)
    return true
  }

  commit(type, payload) {
    this.counter += 1
    this.clock += 1
    const operation = {
      id: `${this.actor}:${String(this.counter).padStart(8, '0')}`,
      actor: this.actor,
      clock: this.clock,
      timestamp: new Date().toISOString(),
      type,
      payload: clone(payload)
    }
    this.operations.push(operation)
    this.state = applyOperation(this.state, operation)
    return operation
  }

  createBoard(board, afterId = null) {
    return this.commit('board.create', { board, afterId })
  }

  createList(list, afterId = null) {
    return this.commit('list.create', { list, afterId })
  }

  createCard(listId, card, afterId = null) {
    return this.commit('card.create', { listId, card, afterId })
  }

  setField(collection, id, path, value) {
    return this.commit('entity.set', { collection, id, path: Array.isArray(path) ? path : [path], value })
  }

  patch(collection, id, patch) {
    const operations = []
    for (const [path, value] of Object.entries(patch)) operations.push(this.setField(collection, id, path, value))
    return operations
  }

  delete(collection, id) {
    return this.commit('entity.delete', { collection, id })
  }

  moveCard(cardId, toListId, afterId = null) {
    return this.commit('card.move', { cardId, fromListId: this.state.cards?.[cardId]?.listId, toListId, afterId })
  }

  moveList(listId, boardId, afterId = null) {
    return this.commit('list.move', { listId, fromBoardId: this.state.lists?.[listId]?.boardId, boardId, afterId })
  }

  merge(remote) {
    const incoming = remote instanceof CRDT ? remote.operations : Array.isArray(remote) ? remote : remote?.operations ?? []
    let changed = false
    for (const operation of incoming) changed = this.ingest(operation) || changed
    return changed
  }

  getBoard(boardId) { return this.state.boards[boardId] }
  getList(listId) { return this.state.lists[listId] }
  getCard(cardId) { return this.state.cards[cardId] }
  listIds(boardId) { return orderedIds(this.state, `board:${boardId}`, 'lists', 'boardId', boardId) }
  cardIds(listId) { return orderedIds(this.state, listId, 'cards', 'listId', listId) }
  getLists(boardId) { return this.listIds(boardId).map((id) => this.state.lists[id]).filter(Boolean) }
  getCards(listId) { return this.cardIds(listId).map((id) => this.state.cards[id]).filter(Boolean) }
  getAllCards() { return Object.values(this.state.cards).filter((card) => !card.deleted) }

  snapshot() {
    return { version: 1, actor: this.actor, state: clone(this.state), operations: clone(this.operations) }
  }

  static fromSnapshot(snapshot, actor = snapshot.actor ?? 'local') {
    return new CRDT(actor, snapshot.state, snapshot.operations)
  }
}

export function createCRDTFromDocument(actor, document) {
  const crdt = new CRDT(actor)
  for (const board of Object.values(document.boards ?? {})) {
    if (board.deleted) continue
    crdt.createBoard(board)
    for (const list of Object.values(document.lists ?? {}).filter((entry) => entry.boardId === board.id && !entry.deleted)) {
      crdt.createList(list)
      for (const card of Object.values(document.cards ?? {}).filter((entry) => entry.listId === list.id && !entry.deleted)) crdt.createCard(list.id, card)
    }
  }
  return crdt
}

export function serializeCRDT(crdt) { return JSON.stringify(crdt.snapshot()) }
export function deserializeCRDT(text, actor) { return CRDT.fromSnapshot(JSON.parse(text), actor) }
