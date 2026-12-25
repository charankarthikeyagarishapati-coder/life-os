export type TaskCategory = 'Study' | 'Personal' | 'Fitness' | 'Project'

export type TaskPriority = 'High' | 'Medium' | 'Low'

export interface RoutineBlock {
  id: string
  timeLabel: string
  title: string
  description: string
  isPlanningWindow?: boolean
  completed: boolean
}

export interface PlannerTask {
  id: string
  date: string // YYYY-MM-DD
  title: string
  timeSlot: string // e.g., "4:30 PM – 5:30 PM" or "Anytime"
  category: TaskCategory
  priority: TaskPriority
  isTop3: boolean
  completed: boolean
  createdAt: string
}

export interface PlannerState {
  tasks: PlannerTask[]
  routinesByDate: Record<string, RoutineBlock[]>
}
