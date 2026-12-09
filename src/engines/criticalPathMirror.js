/**
 * Deterministic Critical Path Method mirror.
 * Supports FS, SS, FF and SF finish/start relationships with signed lags.
 * All durations and dates use the caller's unit (the UI uses calendar days).
 */

export const DEPENDENCY_TYPES = new Set(['FS', 'SS', 'FF', 'SF'])

export function normalizeDependencies(dependencies = []) {
  return dependencies.map((dependency) => {
    if (typeof dependency === 'string' || typeof dependency === 'number') {
      return { id: String(dependency), type: 'FS', lag: 0 }
    }
    return {
      id: String(dependency.id ?? dependency.taskId ?? dependency.predecessorId),
      type: String(dependency.type ?? 'FS').toUpperCase(),
      lag: Number(dependency.lag ?? 0)
    }
  })
}

export function topologicalSort(tasks) {
  const ids = new Set(tasks.map((task) => String(task.id)))
  const indegree = new Map(tasks.map((task) => [String(task.id), 0]))
  const successors = new Map(tasks.map((task) => [String(task.id), []]))
  const missing = []

  for (const task of tasks) {
    const id = String(task.id)
    for (const dependency of normalizeDependencies(task.dependencies)) {
      if (!ids.has(dependency.id)) {
        missing.push({ taskId: id, dependencyId: dependency.id })
        continue
      }
      indegree.set(id, indegree.get(id) + 1)
      successors.get(dependency.id).push(id)
    }
  }

  const queue = tasks
    .map((task) => String(task.id))
    .filter((id) => indegree.get(id) === 0)
    .sort()
  const order = []

  while (queue.length) {
    const id = queue.shift()
    order.push(id)
    for (const successor of successors.get(id) ?? []) {
      indegree.set(successor, indegree.get(successor) - 1)
      if (indegree.get(successor) === 0) {
        queue.push(successor)
        queue.sort()
      }
    }
  }

  return {
    order,
    cyclic: order.length !== tasks.length,
    missing,
    successors
  }
}

const round = (value) => Math.round((value + Number.EPSILON) * 1e6) / 1e6

/** Compute ES/EF/LS/LF, total float and the zero-float critical chain. */
export function computeCriticalPath(inputTasks, options = {}) {
  const tasks = inputTasks.map((raw) => {
    const duration = Number(raw.duration ?? raw.estimateHours ?? raw.estimate ?? 1)
    return {
      ...raw,
      id: String(raw.id),
      duration: Number.isFinite(duration) ? Math.max(0, duration) : 1,
      dependencies: normalizeDependencies(raw.dependencies)
    }
  })
  const taskMap = new Map(tasks.map((task) => [task.id, task]))
  const graph = topologicalSort(tasks)

  if (graph.missing.length) {
    return {
      valid: false,
      error: 'Missing dependency',
      missingDependencies: graph.missing,
      cycles: [],
      tasks: [],
      taskMap: Object.fromEntries(tasks.map((task) => [task.id, null])),
      criticalPath: [],
      duration: 0
    }
  }

  if (graph.cyclic) {
    return {
      valid: false,
      error: 'Dependency cycle detected',
      cycles: tasks.filter((task) => !graph.order.includes(task.id)).map((task) => task.id),
      tasks: [],
      taskMap: Object.fromEntries(tasks.map((task) => [task.id, null])),
      criticalPath: [],
      duration: 0
    }
  }

  const timing = new Map()
  for (const id of graph.order) {
    const task = taskMap.get(id)
    let earliestStart = 0
    for (const dependency of task.dependencies) {
      const parent = timing.get(dependency.id)
      if (!parent) continue
      let constraint
      switch (dependency.type) {
        case 'SS': constraint = parent.ES + dependency.lag; break
        case 'FF': constraint = parent.EF + dependency.lag - task.duration; break
        case 'SF': constraint = parent.ES + dependency.lag - task.duration; break
        default: constraint = parent.EF + dependency.lag
      }
      earliestStart = Math.max(earliestStart, constraint)
    }
    timing.set(id, {
      ES: round(earliestStart),
      EF: round(earliestStart + task.duration)
    })
  }

  const projectFinish = Math.max(0, ...timing.values().map((entry) => entry.EF))
  for (const id of [...graph.order].reverse()) {
    const task = taskMap.get(id)
    const successors = graph.successors.get(id) ?? []
    let latestFinish = projectFinish
    for (const successorId of successors) {
      const successor = taskMap.get(successorId)
      const dependency = successor.dependencies.find((entry) => entry.id === id)
      const child = timing.get(successorId)
      let constraint
      switch (dependency?.type ?? 'FS') {
        case 'SS': constraint = child.LS + (dependency?.lag ?? 0); break
        case 'FF': constraint = child.LF + (dependency?.lag ?? 0); break
        case 'SF': constraint = child.LF - task.duration + (dependency?.lag ?? 0); break
        default: constraint = child.LS + (dependency?.lag ?? 0)
      }
      latestFinish = Math.min(latestFinish, constraint)
    }
    timing.set(id, {
      ...timing.get(id),
      LF: round(latestFinish),
      LS: round(latestFinish - task.duration)
    })
  }

  const resultTasks = tasks.map((task) => {
    const time = timing.get(task.id)
    const totalFloat = round(time.LS - time.ES)
    return {
      id: task.id,
      title: task.title ?? task.id,
      duration: task.duration,
      dependencies: task.dependencies,
      ES: time.ES,
      EF: time.EF,
      LS: time.LS,
      LF: time.LF,
      float: totalFloat,
      isCritical: Math.abs(totalFloat) < 1e-6
    }
  })

  const criticalIds = new Set(resultTasks.filter((task) => task.isCritical).map((task) => task.id))
  const criticalPath = []
  let cursor = resultTasks
    .filter((task) => task.isCritical)
    .sort((a, b) => a.ES - b.ES || a.id.localeCompare(b.id))[0]?.id

  while (cursor && !criticalPath.includes(cursor)) {
    criticalPath.push(cursor)
    const candidates = (graph.successors.get(cursor) ?? [])
      .filter((id) => criticalIds.has(id))
      .sort((a, b) => {
        const at = resultTasks.find((task) => task.id === a)
        const bt = resultTasks.find((task) => task.id === b)
        return at.ES - bt.ES || a.localeCompare(b)
      })
    cursor = candidates[0]
  }

  return {
    valid: true,
    error: null,
    cycles: [],
    projectStart: 0,
    projectFinish,
    duration: projectFinish,
    tasks: resultTasks.sort((a, b) => a.ES - b.ES || a.id.localeCompare(b.id)),
    taskMap: Object.fromEntries(resultTasks.map((task) => [task.id, task])),
    criticalPath
  }
}

export function criticalPathFromCards(cards, projectStart = new Date()) {
  const byId = new Map(cards.map((card) => [card.id, card]))
  const tasks = cards.map((card) => ({
    id: card.id,
    title: card.title,
    duration: Math.max(0.25, Number(card.estimateHours ?? dayDifference(card.startDate, card.dueDate) ?? 1)),
    dependencies: (card.dependencies ?? []).map((dependency) => {
      const id = typeof dependency === 'string' ? dependency : dependency.id
      return { id, type: dependency.type ?? 'FS', lag: Number(dependency.lag ?? 0) }
    })
  }))
  const result = computeCriticalPath(tasks)
  if (!result.valid) return result
  const dayMs = 86_400_000
  return {
    ...result,
    tasks: result.tasks.map((task) => {
      const card = byId.get(task.id)
      return {
        ...task,
        start: new Date(new Date(projectStart).getTime() + task.ES * dayMs).toISOString(),
        finish: new Date(new Date(projectStart).getTime() + task.EF * dayMs).toISOString()
      }
    })
  }
}

function dayDifference(start, end) {
  if (!start || !end) return null
  const a = new Date(start)
  const b = new Date(end)
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return null
  return Math.max(0.25, (b.getTime() - a.getTime()) / 86_400_000)
}
