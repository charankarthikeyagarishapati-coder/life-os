/**
 * On-device IndexedDB storage for raw Daily Vlog video/audio Blobs.
 * Keeps large binary files strictly off localStorage and Postgres.
 */

const DB_NAME = 'lifeos-studio-vlogs-db'
const STORE_NAME = 'vlog-blobs'
const DB_VERSION = 1

function openVlogDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'))
      return
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open IndexedDB.'))
  })
}

export async function putVlogBlob(id: string, blob: Blob): Promise<void> {
  const db = await openVlogDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(blob, id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => {
        const err = tx.error
        if (err && /quota/i.test(err.name + ' ' + err.message)) {
          reject(
            new Error(
              'Local browser storage is full. Use "Delete old local videos" to free space while keeping all AI reports & notes.',
            ),
          )
          return
        }
        reject(err ?? new Error('Failed to save video blob locally.'))
      }
    })
  } finally {
    db.close()
  }
}

export async function getVlogBlob(id: string): Promise<Blob | null> {
  const db = await openVlogDb()
  try {
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(id)
      req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null)
      req.onerror = () => reject(req.error ?? new Error('Failed to load local video.'))
    })
  } finally {
    db.close()
  }
}

export async function deleteVlogBlob(id: string): Promise<void> {
  const db = await openVlogDb()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(id)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete local video.'))
    })
  } finally {
    db.close()
  }
}

export async function getStorageUsageBytes(): Promise<number> {
  try {
    const db = await openVlogDb()
    try {
      return await new Promise<number>((resolve, reject) => {
        let total = 0
        const tx = db.transaction(STORE_NAME, 'readonly')
        const req = tx.objectStore(STORE_NAME).openCursor()
        req.onsuccess = () => {
          const cursor = req.result
          if (!cursor) {
            resolve(total)
            return
          }
          if (cursor.value instanceof Blob) total += cursor.value.size
          cursor.continue()
        }
        req.onerror = () => reject(req.error ?? new Error('Failed to read storage usage.'))
      })
    } finally {
      db.close()
    }
  } catch {
    return 0
  }
}

export function formatBytesCompact(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
