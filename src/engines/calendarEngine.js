export const DAY_MS = 86_400_000

export function startOfMonth(value = new Date()) {
  const date = new Date(value)
  return new Date(date.getFullYear(), date.getMonth(), 1)
}

export function monthMatrix(value = new Date(), weekStart = 1) {
  const first = startOfMonth(value)
  const offset = (first.getDay() - weekStart + 7) % 7
  const start = new Date(first)
  start.setDate(first.getDate() - offset)
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(start)
    date.setDate(start.getDate() + index)
    return { date, key: dateKey(date), inMonth: date.getMonth() === first.getMonth(), day: date.getDate() }
  })
}

export function weekDays(value = new Date(), weekStart = 1) {
  const date = new Date(value)
  const offset = (date.getDay() - weekStart + 7) % 7
  const start = new Date(date)
  start.setDate(date.getDate() - offset)
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(start)
    day.setDate(start.getDate() + index)
    return { date: day, key: dateKey(day), day: day.getDate() }
  })
}

export function dateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

export function cardsByDate(cards, field = 'dueDate') {
  const map = new Map()
  for (const card of cards) {
    const key = card[field]?.slice(0, 10)
    if (!key) continue
    if (!map.has(key)) map.set(key, [])
    map.get(key).push(card)
  }
  return map
}

export function shiftMonth(value, amount) {
  const date = startOfMonth(value)
  date.setMonth(date.getMonth() + amount)
  return date
}

export function shiftWeek(value, amount) {
  const date = new Date(value)
  date.setDate(date.getDate() + amount * 7)
  return date
}
