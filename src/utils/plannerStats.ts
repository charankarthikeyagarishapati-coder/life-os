import type { PlannerTask } from '../types/planner'

export interface DayPlannerStats {
  dayTasks: PlannerTask[]
  top3Tasks: PlannerTask[]
  otherTasks: PlannerTask[]
  top3Done: number
  top3Total: number
  top3Pct: number
  totalDone: number
  totalCount: number
  totalPct: number
  incompleteCount: number
}

/** Single shared completion predicate across Overview, Day Planner, and cards. */
export function isTaskCompleted(
  task: Pick<PlannerTask, 'completed'> & { done?: boolean; status?: string },
): boolean {
  if (typeof task.completed === 'boolean') return task.completed
  if (typeof task.done === 'boolean') return task.done
  if (typeof task.status === 'string') {
    return task.status.toLowerCase() === 'done' || task.status.toLowerCase() === 'completed'
  }
  return Boolean(task.completed)
}

/**
 * Single source of truth for Day Planner & Overview priority/task counts and percentages.
 * Cleanly partitions Top 3 vs Other tasks so no task is silently dropped or miscounted.
 */
export function computeDayPlannerStats(
  tasks: PlannerTask[],
  isoDate: string,
): DayPlannerStats {
  const dayTasks = tasks.filter((t) => t.date === isoDate)
  const top3Tasks = dayTasks.filter((t) => t.isTop3).slice(0, 3)
  const top3IdSet = new Set(top3Tasks.map((t) => t.id))
  const otherTasks = dayTasks.filter((t) => !top3IdSet.has(t.id))

  const top3Done = top3Tasks.filter(isTaskCompleted).length
  const top3Total = top3Tasks.length
  const top3Pct = top3Total > 0 ? Math.round((top3Done / top3Total) * 100) : 0

  const totalCount = dayTasks.length
  const totalDone = dayTasks.filter(isTaskCompleted).length
  const totalPct = totalCount > 0 ? Math.round((totalDone / totalCount) * 100) : 0
  const incompleteCount = totalCount - totalDone

  return {
    dayTasks,
    top3Tasks,
    otherTasks,
    top3Done,
    top3Total,
    top3Pct,
    totalDone,
    totalCount,
    totalPct,
    incompleteCount,
  }
}
