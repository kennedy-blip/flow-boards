import { idb } from './idb.js'
import { STORES } from './schema.js'

const delay = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

export async function enqueueSync(type, payload) {
  return idb.put(STORES.SYNC_QUEUE, {
    type, payload, createdAt: new Date().toISOString(), retries: 0, status: 'pending'
  })
}

export async function getSyncQueue() { return idb.getAll(STORES.SYNC_QUEUE) }

export async function flushSyncQueue(options = {}) {
  if (!navigator.onLine) return { flushed: 0, remaining: await getSyncQueue(), offline: true }
  const endpoint = options.endpoint ?? '/api/sync'
  const queue = await getSyncQueue()
  let flushed = 0
  for (const item of queue) {
    let success = false
    for (let attempt = 0; attempt <= item.retries && attempt < 4; attempt += 1) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: item.id, type: item.type, payload: item.payload })
        })
        if (response.ok || response.status === 204) { success = true; break }
        if (response.status >= 400 && response.status < 500) break
      } catch { /* optional server collaboration; the local vault remains authoritative */ }
      await delay(Math.min(8000, 250 * 2 ** attempt))
    }
    if (success) { await idb.delete(STORES.SYNC_QUEUE, item.id); flushed += 1 }
    else await idb.put(STORES.SYNC_QUEUE, { ...item, retries: Math.min(5, item.retries + 1), status: 'retrying' })
  }
  return { flushed, remaining: await getSyncQueue(), offline: false }
}
