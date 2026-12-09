import { useBoardStore } from '../stores/board.js'

const download = (content, filename, type) => {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url; anchor.download = filename; document.body.appendChild(anchor); anchor.click(); anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const csvCell = (value) => `"${String(value ?? '').replaceAll('"', '""')}"`

export function exportBoardJson(board, state) {
  const payload = { format: 'FLOW-BOARDS/v1', exportedAt: new Date().toISOString(), board, state }
  download(JSON.stringify(payload, null, 2), `${board.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-backup.json`, 'application/json')
}

export function buildCardsCsv(cards, lists) {
  const listName = (id) => lists.find((list) => list.id === id)?.title ?? ''
  const rows = [['ID', 'Title', 'Description', 'List', 'Assignees', 'Labels', 'Start', 'Due', 'Estimate Hours', 'Priority', 'Completed', 'Dependencies'], ...cards.map((card) => [card.id, card.title, card.description, listName(card.listId), (card.members ?? []).join('|'), (card.labels ?? []).join('|'), card.startDate ?? '', card.dueDate ?? '', card.estimateHours ?? '', card.priority, card.completed, (card.dependencies ?? []).map((dependency) => typeof dependency === 'string' ? dependency : dependency.id).join('|')])]
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
}

export function exportCardsCsv(cards, lists) {
  download(buildCardsCsv(cards, lists), 'flow-boards-cards.csv', 'text/csv;charset=utf-8')
}

const icsEscape = (value) => String(value ?? '').replaceAll('\\', '\\\\').replaceAll('\n', '\\n').replaceAll(',', '\\,').replaceAll(';', '\\;')
const icsDate = (value) => String(value).slice(0, 10).replaceAll('-', '')

export function buildCardsIcs(cards, now = new Date()) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FLOW-BOARDS//Project Management//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const card of cards.filter((item) => item.dueDate)) {
    lines.push('BEGIN:VEVENT', `UID:${card.id}@flow-boards.local`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${icsDate(card.startDate ?? card.dueDate)}`, `DTEND;VALUE=DATE:${icsDate(card.dueDate)}`, `SUMMARY:${icsEscape(card.title)}`, `DESCRIPTION:${icsEscape(card.description)}`, `STATUS:${card.completed ? 'COMPLETED' : 'CONFIRMED'}`, 'END:VEVENT')
  }
  lines.push('END:VCALENDAR')
  return lines.join('\r\n')
}

export function exportCardsIcs(cards) {
  download(buildCardsIcs(cards), 'flow-boards-calendar.ics', 'text/calendar;charset=utf-8')
}

export function printBoardReport(board, cards, lists, metrics) {
  const report = window.open('', '_blank', 'noopener,noreferrer')
  if (!report) return false
  const listName = (id) => lists.find((list) => list.id === id)?.title ?? ''
  report.document.write(`<!doctype html><html><head><title>${board.title} — FLOW-BOARDS report</title><style>body{font:14px system-ui;color:#171422;max-width:960px;margin:48px auto;padding:0 24px}h1{font-size:34px;margin-bottom:4px}.meta{color:#6d6882;margin-bottom:32px}.stats{display:flex;gap:16px;margin:24px 0}.stat{padding:16px 20px;border:1px solid #ddd;border-radius:12px;flex:1}.stat strong{display:block;font-size:26px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px;border-bottom:1px solid #e5e3ec;font-size:12px}th{color:#6d6882;text-transform:uppercase;font-size:10px;letter-spacing:.08em}@media print{body{margin:0}.stats{break-inside:avoid}tr{break-inside:avoid}}</style></head><body><h1>${board.title}</h1><div class="meta">Generated ${new Date().toLocaleString()} · FLOW-BOARDS</div><div class="stats"><div class="stat"><strong>${metrics.total}</strong>Cards</div><div class="stat"><strong>${metrics.completion}%</strong>Complete</div><div class="stat"><strong>${metrics.overdue}</strong>Overdue</div></div><table><thead><tr><th>Card</th><th>Status</th><th>Assignee IDs</th><th>Due</th><th>Estimate</th></tr></thead><tbody>${cards.map((card) => `<tr><td>${card.title.replaceAll('<', '&lt;')}</td><td>${listName(card.listId)}</td><td>${(card.members ?? []).join(', ')}</td><td>${card.dueDate ?? '—'}</td><td>${card.estimateHours ?? '—'}h</td></tr>`).join('')}</tbody></table></body></html>`)
  report.document.close()
  setTimeout(() => report.print(), 350)
  return true
}

export function exportEverything() {
  const board = useBoardStore()
  exportBoardJson(board.currentBoard, board.state)
}
