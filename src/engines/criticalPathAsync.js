import { computeCriticalPath } from './criticalPathMirror.js'

export function computeCriticalPathAsync(tasks, options = {}) {
  if (typeof Worker === 'undefined' || tasks.length < 200) return Promise.resolve(computeCriticalPath(tasks, options))
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./criticalPathWorker.js', import.meta.url), { type: 'module' })
    worker.onmessage = (event) => {
      worker.terminate()
      if (event.data.error) reject(new Error(event.data.error))
      else resolve(event.data.result)
    }
    worker.onerror = (error) => { worker.terminate(); reject(error) }
    worker.postMessage({ tasks, options })
  })
}
