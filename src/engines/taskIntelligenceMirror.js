const DAY_MS = 86_400_000
const WEEKDAYS = {
  sunday: 0, sun: 0, monday: 1, mon: 1, tuesday: 2, tue: 2, tues: 2,
  wednesday: 3, wed: 3, thursday: 4, thu: 4, thur: 4, thurs: 4,
  friday: 5, fri: 5, saturday: 6, sat: 6
}

export function toUtcDate(value = new Date()) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split('-').map(Number)
    return new Date(Date.UTC(year, month - 1, day))
  }
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value)
  if (Number.isNaN(date.getTime())) return new Date()
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10)
}

export function addDays(value, amount) {
  const date = toUtcDate(value)
  date.setUTCDate(date.getUTCDate() + amount)
  return date
}

export function nextWeekday(value, weekday, strict = false) {
  const date = toUtcDate(value)
  const delta = (weekday - date.getUTCDay() + 7) % 7
  date.setUTCDate(date.getUTCDate() + (strict && delta === 0 ? 7 : delta))
  return date
}

function addMonths(value, amount) {
  const date = toUtcDate(value)
  const day = date.getUTCDate()
  date.setUTCDate(1)
  date.setUTCMonth(date.getUTCMonth() + amount)
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate()
  date.setUTCDate(Math.min(day, lastDay))
  return date
}

export function extractDueDate(text, baseDate = new Date()) {
  const normalized = String(text).replace(/\s+/g, ' ')
  let match = normalized.match(/\b(today|tomorrow|yesterday)\b/i)
  if (match) {
    const offset = match[1].toLowerCase() === 'tomorrow' ? 1 : match[1].toLowerCase() === 'yesterday' ? -1 : 0
    return { date: formatDate(addDays(baseDate, offset)), token: match[0], start: match.index, end: match.index + match[0].length }
  }
  match = normalized.match(/\bin\s+(\d+)\s+(day|days|week|weeks)\b/i)
  if (match) {
    const multiplier = /week/i.test(match[2]) ? 7 : 1
    return { date: formatDate(addDays(baseDate, Number(match[1]) * multiplier)), token: match[0], start: match.index, end: match.index + match[0].length }
  }
  match = normalized.match(/\b(next\s+)?(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat)\b/i)
  if (match) {
    return {
      date: formatDate(nextWeekday(baseDate, WEEKDAYS[match[2].toLowerCase()], Boolean(match[1]))),
      token: match[0], start: match.index, end: match.index + match[0].length
    }
  }
  match = normalized.match(/\b(next\s+week|next\s+month)\b/i)
  if (match) {
    const date = /month/i.test(match[1]) ? addMonths(baseDate, 1) : addDays(baseDate, 7)
    return { date: formatDate(date), token: match[0], start: match.index, end: match.index + match[0].length }
  }
  match = normalized.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (match) {
    const date = new Date(`${match[1]}T00:00:00.000Z`)
    if (!Number.isNaN(date.getTime())) return { date: match[1], token: match[0], start: match.index, end: match.index + match[0].length }
  }
  return null
}

export function parseEstimate(text) {
  const match = String(text).match(/(?<![\d.])(\d+(?:\.\d+)?)\s*(hours?|hrs?|h|days?|d)\b/i)
  if (!match) return null
  const value = Number(match[1])
  const hours = /^(d|days?)$/i.test(match[2]) ? value * 8 : value
  return { hours, token: match[0], start: match.index, end: match.index + match[0].length }
}

export function extractRecurrence(text) {
  const match = String(text).match(/\bevery\s+(sunday|sun|monday|mon|tuesday|tue|tues|wednesday|wed|thursday|thu|thur|thurs|friday|fri|saturday|sat)\b/i)
  if (!match) return null
  return {
    frequency: 'weekly',
    interval: 1,
    weekday: WEEKDAYS[match[1].toLowerCase()],
    label: `Every ${match[1]}`,
    token: match[0], start: match.index, end: match.index + match[0].length
  }
}

/** Parse deterministic task language into a card-shaped draft. */
export function parseTaskNl(input, options = {}) {
  const text = String(input ?? '').trim()
  const baseDate = options.baseDate ?? options.now ?? new Date()
  const tokens = []
  const due = extractDueDate(text, baseDate)
  const estimateSource = due
    ? text.slice(0, due.start) + ' '.repeat(due.end - due.start) + text.slice(due.end)
    : text
  const estimate = parseEstimate(estimateSource)
  const recurrence = extractRecurrence(text)
  if (due) tokens.push(due)
  if (estimate) tokens.push(estimate)
  if (recurrence) tokens.push(recurrence)

  const labels = []
  for (const match of text.matchAll(/#([\p{L}\p{N}_-]+)/gu)) {
    labels.push({ name: match[1].toLowerCase(), color: 'violet', token: match[0], start: match.index, end: match.index + match[0].length })
  }
  tokens.push(...labels)

  let priority = null
  for (const match of text.matchAll(/!(low|medium|high|urgent)\b/gi)) {
    priority = match[1].toLowerCase()
    tokens.push({ token: match[0], start: match.index, end: match.index + match[0].length })
  }

  let assignee = null
  const assigneeMatch = text.match(/(?:@([\p{L}\p{N}'’-]+)|with\s+([A-Z][\p{L}\p{N}'’-]*(?:\s+[A-Z][\p{L}\p{N}'’-]*)?))/u)
  if (assigneeMatch) {
    assignee = (assigneeMatch[1] ?? assigneeMatch[2]).trim()
    const index = assigneeMatch.index
    tokens.push({ token: assigneeMatch[0], start: index, end: index + assigneeMatch[0].length })
  }

  const rawRanges = tokens
    .filter((token) => Number.isInteger(token.start) && Number.isInteger(token.end))
    .sort((a, b) => a.start - b.start || a.end - b.end)
  const ranges = []
  for (const range of rawRanges) {
    const previous = ranges.at(-1)
    if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end)
    else ranges.push({ start: range.start, end: range.end })
  }
  let title = text
  for (let index = ranges.length - 1; index >= 0; index -= 1) {
    const range = ranges[index]
    title = title.slice(0, range.start) + ' '.repeat(range.end - range.start) + title.slice(range.end)
  }
  title = title.replace(/\s+/g, ' ').replace(/^[\s,;:-]+|[\s,;:-]+$/g, '').trim()

  return {
    title: title || 'Untitled task',
    assignee,
    dueDate: due?.date ?? null,
    estimateHours: estimate?.hours ?? null,
    labels,
    priority,
    recurrence: recurrence ? { frequency: recurrence.frequency, interval: recurrence.interval, weekday: recurrence.weekday } : null,
    confidence: Number((0.45 + Math.min(0.5, tokens.length * 0.1)).toFixed(2)),
    tokens
  }
}

export function parseTaskIntelligence(...args) {
  return parseTaskNl(...args)
}
