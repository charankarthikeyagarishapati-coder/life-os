import {
  createEmptyLog,
  createSeedProductivityLogs,
} from '../data/productivityConstants'
import type {
  DailyHabitLog,
  ProductivityLogsMap,
} from '../types/productivity'
import { emitSyncDirty } from './syncBus'

const STORAGE_KEY = 'lifeos.productivity.logs.v1'

export interface ProductivityStorageService {
  loadLogs(): ProductivityLogsMap
  saveLogs(logs: ProductivityLogsMap): void
  getLogForDate(logs: ProductivityLogsMap, date: string): DailyHabitLog
  resetToSeed(): ProductivityLogsMap
}

export const productivityStorage: ProductivityStorageService = {
  loadLogs(): ProductivityLogsMap {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as ProductivityLogsMap
        if (parsed && typeof parsed === 'object') {
          return parsed
        }
      }
    } catch {
      // Fallback to seed data
    }
    const seed = createSeedProductivityLogs()
    this.saveLogs(seed)
    return seed
  },

  saveLogs(logs: ProductivityLogsMap): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(logs))
      emitSyncDirty('productivity')
    } catch {
      // Ignore storage quota issues
    }
  },

  getLogForDate(logs: ProductivityLogsMap, date: string): DailyHabitLog {
    return logs[date] ?? createEmptyLog(date)
  },

  resetToSeed(): ProductivityLogsMap {
    const seed = createSeedProductivityLogs()
    this.saveLogs(seed)
    return seed
  },
}
