import { reactive, watch } from 'vue'
import { WebRTCMesh } from './webrtcMesh.js'

const CHANNEL = 'flow-boards-collab-v1'

function operationsForBoard(board, boardId, source = board.crdt.operations) {
  const state = board.crdt.state
  const listBoard = (listId) => state.lists?.[listId]?.boardId
  const entityBoard = (collection, id) => {
    if (collection === 'boards') return id
    if (collection === 'lists') return state.lists?.[id]?.boardId
    if (collection === 'cards') return listBoard(state.cards?.[id]?.listId)
    return null
  }
  return source.filter((operation) => {
    const payload = operation.payload ?? {}
    switch (operation.type) {
      case 'board.create': return payload.board?.id === boardId
      case 'list.create': return payload.list?.boardId === boardId
      case 'card.create': return listBoard(payload.listId ?? payload.card?.listId) === boardId
      case 'entity.set':
      case 'entity.delete': return entityBoard(payload.collection, payload.id) === boardId
      case 'card.move': return listBoard(payload.toListId) === boardId || listBoard(payload.fromListId) === boardId
      case 'list.move': return (payload.boardId ?? state.lists?.[payload.listId]?.boardId) === boardId || payload.fromBoardId === boardId
      default: return false
    }
  })
}

export function createCollaboration(board, options = {}) {
  const peers = reactive({})
  const cursors = reactive({})
  const localActor = board.crdt.actor
  let channel = null
  let mesh = null
  const meshKnown = new Set()
  let heartbeat = null
  let cleanup = null
  let sentCount = board.crdt.operations.length
  let lastCursor = 0
  let stopped = false

  const post = (message) => {
    const frame = { ...message, actor: localActor, boardId: board.activeBoardId, at: Date.now() }
    channel?.postMessage(frame)
    mesh?.broadcast(frame)
  }
  const presence = () => post({ type: 'presence', name: options.name ?? 'You', color: options.color ?? '#b8a7ff' })
  const sendOperations = (full = false) => {
    const operations = full ? operationsForBoard(board, board.activeBoardId) : operationsForBoard(board, board.activeBoardId, board.crdt.operations.slice(sentCount))
    if (operations.length) post({ type: 'ops', operations })
    sentCount = board.crdt.operations.length
  }
  const clearPeers = () => {
    for (const actor of Object.keys(peers)) delete peers[actor]
    for (const actor of Object.keys(cursors)) delete cursors[actor]
    meshKnown.clear()
  }
  const receive = (event) => {
    const message = event.data
    if (!message || message.actor === localActor || stopped) return
    if (message.boardId && message.boardId !== board.activeBoardId) return
    if (message.type === 'hello') {
      peers[message.actor] = { actor: message.actor, name: message.name ?? 'Guest', color: message.color ?? '#79d9ff', lastSeen: Date.now() }
      presence()
      sendOperations(true)
    }
    if (message.type === 'presence') peers[message.actor] = { actor: message.actor, name: message.name ?? 'Guest', color: message.color ?? '#79d9ff', lastSeen: Date.now() }
    if (message.type === 'ops' && Array.isArray(message.operations)) {
      board.mergeRemoteOperations(message.operations)
      sentCount = board.crdt.operations.length
    }
    if (message.type === 'cursor') cursors[message.actor] = { ...peers[message.actor], x: message.x, y: message.y, at: Date.now() }
    if (message.type === 'bye') { delete peers[message.actor]; delete cursors[message.actor] }
  }
  const onMeshMessage = (message) => {
    if (!message || message.actor === localActor || stopped) return
    if (message.boardId && message.boardId !== board.activeBoardId) return
    if (message.type === 'ops' && Array.isArray(message.operations)) {
      board.mergeRemoteOperations(message.operations)
      sentCount = board.crdt.operations.length
    }
    if (message.type === 'presence' || message.type === 'hello') {
      const isNew = !meshKnown.has(message.actor)
      meshKnown.add(message.actor)
      peers[message.actor] = { actor: message.actor, name: message.name ?? 'Remote guest', color: message.color ?? '#70cfff', lastSeen: Date.now() }
      if (isNew) sendOperations(true)
    }
    if (message.type === 'cursor') cursors[message.actor] = { ...peers[message.actor], x: message.x, y: message.y, at: Date.now() }
    if (message.type === 'bye') { delete peers[message.actor]; delete cursors[message.actor] }
  }
  const canUseRemote = () => options.remote !== false && Boolean(options.signalingUrl || import.meta.env.VITE_COLLAB_URL) && typeof WebSocket !== 'undefined' && typeof RTCPeerConnection !== 'undefined' && !['localhost', '127.0.0.1'].includes(location.hostname)
  const startMesh = () => {
    mesh?.close()
    mesh = null
    if (!canUseRemote()) return
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    mesh = new WebRTCMesh({
      signalingUrl: options.signalingUrl ?? import.meta.env.VITE_COLLAB_URL,
      getBoardId: () => board.activeBoardId,
      onMessage: onMeshMessage,
      onPeerOpen: () => { presence(); sendOperations(true) }
    })
    mesh.connect().catch(() => {})
  }
  const start = () => {
    if ('BroadcastChannel' in window) {
      channel = new BroadcastChannel(options.channel ?? CHANNEL)
      channel.onmessage = receive
    }
    startMesh()
    post({ type: 'hello', name: options.name ?? 'You', color: options.color ?? '#b8a7ff' })
    heartbeat = setInterval(presence, 5000)
    cleanup = setInterval(() => {
      const cutoff = Date.now() - 16_000
      for (const [actor, peer] of Object.entries(peers)) if (peer.lastSeen < cutoff) { delete peers[actor]; delete cursors[actor] }
      for (const [actor, cursor] of Object.entries(cursors)) if (cursor.at < cutoff) delete cursors[actor]
    }, 5000)
  }

  const stopWatch = watch(() => board.revision, () => {
    if (!stopped && (channel || mesh)) sendOperations(false)
  })
  const stopBoardWatch = watch(() => board.activeBoardId, (next, previous) => {
    if (!next || next === previous || stopped) return
    clearPeers()
    sentCount = board.crdt.operations.length
    startMesh()
    post({ type: 'hello', name: options.name ?? 'You', color: options.color ?? '#b8a7ff' })
  })

  const moveCursor = (x, y) => {
    const now = performance.now()
    if (now - lastCursor < 45) return
    lastCursor = now
    post({ type: 'cursor', x, y })
  }

  const stop = () => {
    if (stopped) return
    post({ type: 'bye' })
    stopped = true
    stopWatch()
    stopBoardWatch()
    clearInterval(heartbeat); clearInterval(cleanup)
    channel?.close()
    mesh?.close()
  }

  start()
  return { peers, cursors, localActor, moveCursor, stop, transport: 'BroadcastChannel + optional WebRTC · live CRDT' }
}
