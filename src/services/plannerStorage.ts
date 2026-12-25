import {
  createDefaultRoutine,
  createSeedPlannerState,
} from '../data/plannerConstants'
import type { PlannerState, RoutineBlock } from '../types/planner'
import { emitSyncDirty } from './syncBus'

const STORAGE_KEY = 'lifeos.planner.state.v1'

export interface PlannerStorageService {
  loadState(): PlannerState
  saveState(state: PlannerState): void
  getRoutineForDate(state: PlannerState, date: string): RoutineBlock[]
  resetToSeed(): PlannerState
}

export const plannerStorage: PlannerStorageService = {
  loadState(): PlannerState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as PlannerState
        if (parsed && Array.isArray(parsed.tasks) && parsed.routinesByDate) {
          return parsed
        }
      }
    } catch {
      // Fallback to seed state
    }
    const seed = createSeedPlannerState()
    this.saveState(seed)
    return seed
  },

  saveState(state: PlannerState): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
      emitSyncDirty('planner')
    } catch {
      // Ignore storage quota issues
    }
  },

  getRoutineForDate(state: PlannerState, date: string): RoutineBlock[] {
    return state.routinesByDate[date] ?? createDefaultRoutine()
  },

  resetToSeed(): PlannerState {
    const seed = createSeedPlannerState()
    this.saveState(seed)
    return seed
  },
}
