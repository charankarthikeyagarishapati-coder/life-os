export type SyncSlice =
  | 'money-transactions'
  | 'money-rules'
  | 'money-custom-categories'
  | 'money-budgets'
  | 'tutor-courses'
  | 'tutor-vault'
  | 'planner'
  | 'productivity'

type SyncListener = (slice: SyncSlice) => void

const listeners = new Set<SyncListener>()
let suppressDepth = 0

export function subscribeSyncDirty(listener: SyncListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function emitSyncDirty(slice: SyncSlice): void {
  if (suppressDepth > 0) return
  for (const listener of listeners) {
    listener(slice)
  }
}

export function withSuppressSync<T>(fn: () => T): T {
  suppressDepth += 1
  try {
    return fn()
  } finally {
    suppressDepth -= 1
  }
}
