import { computeCriticalPath } from './criticalPathMirror.js'

self.onmessage = (event) => {
  const { id, tasks, options } = event.data
  try {
    const result = computeCriticalPath(tasks, options)
    self.postMessage({ id, result })
  } catch (error) {
    self.postMessage({ id, error: error.message })
  }
}
