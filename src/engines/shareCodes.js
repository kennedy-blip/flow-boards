const PREFIX = 'FLOW-BOARD://v1:'
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let index = 0; index < 256; index += 1) {
    let value = index
    for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1
    table[index] = value >>> 0
  }
  return table
})()

export function crc32(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let crc = 0xffffffff
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

export function base64UrlEncode(value) {
  const bytes = typeof value === 'string' ? new TextEncoder().encode(value) : value
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export function base64UrlDecode(value) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/').padEnd(Math.ceil(value.length / 4) * 4, '=')
  const binary = atob(base64)
  return new Uint8Array([...binary].map((character) => character.charCodeAt(0)))
}

export function createShareCode(board, state) {
  const boardLists = Object.values(state.lists).filter((list) => list.boardId === board.id && !list.deleted && !list.archived)
  const listIds = new Set(boardLists.map((list) => list.id))
  const boardCards = Object.values(state.cards).filter((card) => listIds.has(card.listId) && !card.deleted)
  const payload = {
    format: 'FLOW-BOARD/v1', createdAt: new Date().toISOString(),
    board: JSON.parse(JSON.stringify(board)), lists: boardLists, cards: boardCards
  }
  const json = JSON.stringify(payload)
  const encoded = base64UrlEncode(json)
  return `${PREFIX}${encoded}.${crc32(json).toString(16).padStart(8, '0')}`
}

export function parseShareCode(code) {
  const input = String(code ?? '').trim()
  if (!input.startsWith(PREFIX)) throw new Error('This is not a FLOW-BOARD://v1 share code')
  const [encoded, checksum] = input.slice(PREFIX.length).split('.')
  if (!encoded || !checksum) throw new Error('Share code is incomplete')
  const bytes = base64UrlDecode(encoded)
  const json = new TextDecoder().decode(bytes)
  if (crc32(json).toString(16).padStart(8, '0') !== checksum.toLowerCase()) throw new Error('Share code checksum does not match')
  const payload = JSON.parse(json)
  if (payload.format !== 'FLOW-BOARD/v1' || !payload.board?.id || !Array.isArray(payload.lists) || !Array.isArray(payload.cards)) throw new Error('Unsupported share payload')
  return payload
}

export function remapSharedDocument(payload) {
  const boardId = `board_shared_${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`
  const listMap = new Map(payload.lists.map((list) => [list.id, `list_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`]))
  const cardMap = new Map(payload.cards.map((card) => [card.id, `card_${crypto.randomUUID().replaceAll('-', '').slice(0, 12)}`]))
  const board = { ...structuredClone(payload.board), id: boardId, title: `${payload.board.title} (shared)`, guests: [], createdAt: new Date().toISOString() }
  const lists = payload.lists.map((list) => ({ ...structuredClone(list), id: listMap.get(list.id), boardId }))
  const cards = payload.cards.map((card) => ({
    ...structuredClone(card), id: cardMap.get(card.id), listId: listMap.get(card.listId) ?? lists[0]?.id,
    dependencies: (card.dependencies ?? []).map((dependency) => cardMap.get(typeof dependency === 'string' ? dependency : dependency.id)).filter(Boolean),
    comments: []
  }))
  return { boards: { [board.id]: board }, lists: Object.fromEntries(lists.map((list) => [list.id, list])), cards: Object.fromEntries(cards.map((card) => [card.id, card])), sequences: {}, meta: { importedAt: new Date().toISOString() } }
}

export function inviteUrl(code, boardId) {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = `#/board/${boardId}`
  url.searchParams.set('share', code)
  return url.toString()
}
