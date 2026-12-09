import { computeCriticalPath } from './criticalPathMirror.js'

export const DAY_MS = 86_400_000
export const toDay = (value, fallback = new Date()) => {
  const date = value ? new Date(value) : new Date(fallback)
  if (Number.isNaN(date.getTime())) return new Date(fallback)
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}
export const dayIndex = (value, origin) => Math.round((toDay(value, origin) - toDay(origin)) / DAY_MS)
export const dateFromIndex = (index, origin) => new Date(toDay(origin).getTime() + index * DAY_MS)
export const isoDate = (value) => toDay(value).toISOString().slice(0, 10)

export function buildGantt(cards, options = {}) {
  const origin = toDay(options.startDate ?? options.origin ?? new Date())
  const validCards = cards.filter((card) => !card.deleted)
  const fallbackDuration = (card, index) => {
    if (card.startDate && card.dueDate) return Math.max(1, dayIndex(card.dueDate, origin) - dayIndex(card.startDate, origin) + 1)
    if (card.estimateHours) return Math.max(1, Math.ceil(card.estimateHours / 8))
    return 1
  }
  const tasks = validCards.map((card, index) => {
    const startIndex = card.startDate ? dayIndex(card.startDate, origin) : card.dueDate ? dayIndex(card.dueDate, origin) - fallbackDuration(card, index) + 1 : index
    const duration = fallbackDuration(card, index)
    return {
      id: card.id, title: card.title, card,
      startIndex, endIndex: startIndex + duration - 1, duration,
      dependencies: card.dependencies ?? [],
      baselineStart: card.baselineStart ? dayIndex(card.baselineStart, origin) : null,
      baselineEnd: card.baselineEnd ? dayIndex(card.baselineEnd, origin) : null
    }
  })
  const cpm = computeCriticalPath(tasks.map((task) => ({ id: task.id, title: task.title, duration: task.duration, dependencies: task.dependencies })))
  const min = tasks.length ? Math.min(...tasks.map((task) => task.startIndex)) : 0
  const max = tasks.length ? Math.max(...tasks.map((task) => task.endIndex)) : 13
  const totalDays = Math.max(14, max - min + 1)
  return { origin, tasks, cpm, min, max, totalDays, criticalIds: new Set(cpm.criticalPath ?? []) }
}

export function ganttPosition(task, dayWidth, todayIndex, min, labelWidth = 0) {
  return {
    left: labelWidth + (task.startIndex - min) * dayWidth + 8,
    width: Math.max(18, task.duration * dayWidth - 12),
    top: 0,
    todayX: (todayIndex - min) * dayWidth
  }
}

export function dependencyPath(from, to, fromY = 21, toY = fromY) {
  const fromX = from.left + from.width
  const toX = to.left
  const bend = Math.max(18, Math.abs(toX - fromX) * 0.35)
  return `M ${fromX} ${fromY} C ${fromX + bend} ${fromY}, ${toX - bend} ${toY}, ${toX} ${toY}`
}

export function rescheduleTask(card, newStartIndex, origin, newDuration = null) {
  const start = isoDate(dateFromIndex(newStartIndex, origin))
  const duration = newDuration ?? Math.max(1, card.startDate && card.dueDate ? dayIndex(card.dueDate, origin) - dayIndex(card.startDate, origin) + 1 : Math.ceil((card.estimateHours ?? 8) / 8))
  return { startDate: start, dueDate: isoDate(dateFromIndex(newStartIndex + duration - 1, origin)) }
}
