import { boardMetrics } from './boardModel.js'

const DAY_MS = 86_400_000
const dayKey = (value) => new Date(value).toISOString().slice(0, 10)

export function cardsByList(cards, lists) {
  return lists.map((list) => ({ id: list.id, title: list.title, count: cards.filter((card) => card.listId === list.id).length, color: list.accent ?? '#9b8cff' }))
}

export function burndown(cards, startDate, endDate) {
  const start = new Date(startDate)
  const end = new Date(endDate)
  const days = Math.max(1, Math.ceil((end - start) / DAY_MS) + 1)
  const total = cards.length || 1
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY_MS)
    const key = dayKey(date)
    const done = cards.filter((card) => card.completed && card.updatedAt?.slice(0, 10) <= key).length
    return { date: key, remaining: Math.max(0, cards.length - done), ideal: Math.max(0, total - (total * index) / Math.max(1, days - 1)), done }
  })
}

export function throughput(cards, days = 14) {
  const end = new Date()
  const start = new Date(end.getTime() - (days - 1) * DAY_MS)
  const buckets = Array.from({ length: days }, (_, index) => {
    const date = new Date(start.getTime() + index * DAY_MS)
    const key = dayKey(date)
    return { date: key, count: cards.filter((card) => card.completed && card.updatedAt?.slice(0, 10) === key).length }
  })
  return { buckets, total: buckets.reduce((sum, bucket) => sum + bucket.count, 0), average: buckets.reduce((sum, bucket) => sum + bucket.count, 0) / days }
}

export function cycleTime(cards) {
  const completed = cards.filter((card) => card.completed && card.createdAt && card.updatedAt)
  if (!completed.length) return { averageHours: 0, medianHours: 0, samples: 0 }
  const values = completed.map((card) => Math.max(0, (new Date(card.updatedAt) - new Date(card.createdAt)) / 3_600_000)).sort((a, b) => a - b)
  const middle = Math.floor(values.length / 2)
  return { averageHours: values.reduce((sum, value) => sum + value, 0) / values.length, medianHours: values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2, samples: values.length }
}

export function dueThisWeek(cards, now = new Date()) {
  const end = new Date(now.getTime() + 7 * DAY_MS)
  return cards.filter((card) => card.dueDate && new Date(card.dueDate) >= now && new Date(card.dueDate) <= end).sort((a, b) => a.dueDate.localeCompare(b.dueDate))
}

export function dashboardData(board, lists, cards, now = new Date()) {
  const dates = cards.map((card) => card.dueDate).filter(Boolean).sort()
  const start = dates[0] ?? now.toISOString().slice(0, 10)
  const end = dates.at(-1) ?? new Date(now.getTime() + 13 * DAY_MS).toISOString().slice(0, 10)
  return {
    metrics: boardMetrics(board, lists, cards),
    byList: cardsByList(cards, lists),
    burndown: burndown(cards, start, end),
    throughput: throughput(cards),
    cycleTime: cycleTime(cards),
    dueThisWeek: dueThisWeek(cards, now)
  }
}
