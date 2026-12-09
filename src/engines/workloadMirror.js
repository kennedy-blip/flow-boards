const DAY_MS = 86_400_000

const toDay = (value) => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}
const daysBetween = (a, b) => Math.round((b - a) / DAY_MS)
const isoFromDay = (day) => new Date(day).toISOString().slice(0, 10)

function qualified(task, member) {
  const required = task.requiredSkills ?? task.skills ?? []
  const skills = new Set(member.skills ?? [])
  if (!required.every((skill) => skills.has(skill))) return false
  if (task.allowedMemberIds?.length && !task.allowedMemberIds.includes(member.id)) return false
  return true
}

function variance(values) {
  if (!values.length) return 0
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length
  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0)
}

/** Greedy leveling with deterministic refinement and constraint checks. */
export function rebalanceWorkload(input, options = {}) {
  const now = options.today ? new Date(`${options.today}T00:00:00.000Z`) : new Date()
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const members = input.members.map((member) => ({ ...member, skills: member.skills ?? [] }))
  const tasks = input.tasks.map((task) => ({ ...task }))
  const memberMap = new Map(members.map((member) => [member.id, member]))
  const taskDays = new Map()

  for (const task of tasks) {
    const start = toDay(task.startDate ?? task.start ?? today)
    const end = toDay(task.dueDate ?? task.due ?? task.startDate ?? task.start ?? today)
    const safeStart = start ?? today
    const safeEnd = end == null ? safeStart : Math.max(safeStart, end)
    taskDays.set(task.id, { start: safeStart, end: safeEnd, days: daysBetween(safeStart, safeEnd) + 1 })
  }

  const starts = tasks.map((task) => taskDays.get(task.id).start)
  const ends = tasks.map((task) => taskDays.get(task.id).end)
  const horizonStart = starts.length ? Math.min(...starts) : today
  const horizonEnd = ends.length ? Math.max(...ends) : today
  const horizonDays = Math.max(1, daysBetween(horizonStart, horizonEnd) + 1)
  const loads = Object.fromEntries(members.map((member) => [member.id, 0]))

  for (const task of tasks) {
    if (task.assignee && loads[task.assignee] != null) loads[task.assignee] += Number(task.estimateHours ?? 0)
  }
  const originalLoads = { ...loads }
  const originalVariance = variance(Object.values(loads))
  const capacities = Object.fromEntries(members.map((member) => [
    member.id,
    Number(member.capacityPerDay ?? member.dailyCapacity ?? 8) * horizonDays
  ]))
  const moves = []

  const candidates = tasks
    .filter((task) => task.assignee && loads[task.assignee] > (capacities[task.assignee] ?? Infinity))
    .sort((a, b) => (Number(b.float ?? 0) - Number(a.float ?? 0)) || String(b.id).localeCompare(String(a.id)))

  for (const task of candidates) {
    const source = task.assignee
    const targets = members
      .filter((member) => member.id !== source && qualified(task, member))
      .sort((a, b) => loads[a.id] - loads[b.id] || a.id.localeCompare(b.id))
    if (!targets.length) continue

    const amount = Number(task.estimateHours ?? 0)
    if (!Number.isFinite(amount) || amount <= 0) continue
    const taskDay = taskDays.get(task.id)
    const critical = Boolean(task.isCritical)
    if (critical && taskDay.start < today) continue

    let best = null
    for (const target of targets) {
      const nextLoads = { ...loads, [source]: loads[source] - amount, [target.id]: loads[target.id] + amount }
      const nextVariance = variance(Object.values(nextLoads))
      if (!best || nextVariance < best.variance - 1e-9 || (Math.abs(nextVariance - best.variance) < 1e-9 && target.id.localeCompare(best.target.id) < 0)) {
        best = { target, variance: nextVariance, loads: nextLoads }
      }
    }
    if (!best || best.variance >= variance(Object.values(loads)) - 1e-9) continue

    const previousLoads = { ...loads }
    task.assignee = best.target.id
    Object.assign(loads, best.loads)
    moves.push({
      taskId: task.id,
      title: task.title,
      from: source,
      to: best.target.id,
      hours: amount,
      float: Number(task.float ?? 0),
      startDate: isoFromDay(critical ? Math.max(taskDay.start, today) : taskDay.start),
      before: previousLoads,
      after: { ...loads },
      varianceBefore: variance(Object.values(previousLoads)),
      varianceAfter: best.variance
    })
  }

  const finalVariance = variance(Object.values(loads))
  return {
    members: members.map((member) => ({
      ...member,
      load: loads[member.id],
      capacity: capacities[member.id],
      ratio: capacities[member.id] > 0 ? loads[member.id] / capacities[member.id] : loads[member.id] > 0 ? Infinity : 0
    })),
    tasks,
    moves,
    originalLoads,
    loads,
    originalVariance,
    variance: finalVariance,
    improvement: originalVariance - finalVariance,
    horizon: { start: isoFromDay(horizonStart), end: isoFromDay(horizonEnd), days: horizonDays }
  }
}

export function buildHeatmap(input, options = {}) {
  const rebalance = rebalanceWorkload(input, options)
  const today = options.today ? toDay(`${options.today}T00:00:00.000Z`) : toDay(new Date())
  const horizonDays = rebalance.horizon.days
  const days = Array.from({ length: horizonDays }, (_, index) => isoFromDay(rebalance.horizon.start && new Date(`${rebalance.horizon.start}T00:00:00.000Z`).getTime() + index * DAY_MS))
  const rows = rebalance.members.map((member) => {
    const cells = days.map((date) => {
      const load = rebalance.tasks
        .filter((task) => task.assignee === member.id && toDay(task.startDate ?? task.start ?? today) <= toDay(date) && toDay(task.dueDate ?? task.due ?? task.startDate ?? task.start ?? today) >= toDay(date))
        .reduce((sum, task) => sum + Number(task.estimateHours ?? 0) / Math.max(1, daysBetween(toDay(task.startDate ?? task.start ?? today), toDay(task.dueDate ?? task.due ?? today)) + 1), 0)
      const capacity = Number(member.capacityPerDay ?? member.dailyCapacity ?? 8)
      return { date, load: Math.round(load * 100) / 100, capacity, ratio: capacity ? load / capacity : load > 0 ? Infinity : 0 }
    })
    return { member, cells }
  })
  return { rows, days, ...rebalance }
}
