import { DB_NAME, DB_VERSION, SCHEMA, STORES } from './schema.js'

let databasePromise = null

export function openDatabase() {
  if (!('indexedDB' in globalThis)) return Promise.reject(new Error('IndexedDB is not available'))
  if (databasePromise) return databasePromise
  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      for (const store of SCHEMA) {
        if (!database.objectStoreNames.contains(store.name)) {
          const objectStore = database.createObjectStore(store.name, { keyPath: store.keyPath, autoIncrement: store.autoIncrement })
          if (store.name === 'offline_sync_queue') objectStore.createIndex('status', 'status')
          if (store.name === 'focus_sessions') objectStore.createIndex('cardId', 'cardId')
        }
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
  return databasePromise
}

async function transaction(storeName, mode, work) {
  const database = await openDatabase()
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode)
    const store = transaction.objectStore(storeName)
    let result
    try { result = work(store) } catch (error) { reject(error); return }
    transaction.oncomplete = () => resolve(result?.result ?? result)
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

export const idb = {
  async get(store, key) {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const request = database.transaction(store, 'readonly').objectStore(store).get(key)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  },
  async getAll(store) {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const request = database.transaction(store, 'readonly').objectStore(store).getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  },
  async put(store, value, key) { return transaction(store, 'readwrite', (objectStore) => key === undefined ? objectStore.put(value) : objectStore.put(value, key)) },
  async delete(store, key) { return transaction(store, 'readwrite', (objectStore) => objectStore.delete(key)) },
  async clear(store) { return transaction(store, 'readwrite', (objectStore) => objectStore.clear()) },
  async count(store) {
    const database = await openDatabase()
    return new Promise((resolve, reject) => {
      const request = database.transaction(store, 'readonly').objectStore(store).count()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
  }
}

export async function persistWorkspace(snapshot) {
  return idb.put(STORES.BOARDS, { id: 'workspace', ...snapshot, savedAt: new Date().toISOString() })
}

export async function loadWorkspace() {
  return idb.get(STORES.BOARDS, 'workspace')
}
