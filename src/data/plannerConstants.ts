import type {
  PlannerState,
  PlannerTask,
  RoutineBlock,
  TaskCategory,
  TaskPriority,
} from '../types/planner'

export const TASK_CATEGORIES: TaskCategory[] = [
  'Study',
  'Personal',
  'Fitness',
  'Project',
]

export const TASK_PRIORITIES: TaskPriority[] = ['High', 'Medium', 'Low']

export const TIME_SLOT_PRESETS: string[] = [
  'Anytime',
  '8:00 AM – 8:30 AM',
  '4:15 PM – 5:15 PM',
  '5:15 PM – 6:00 PM',
  '7:45 PM – 9:00 PM',
  '9:00 PM – 10:30 PM',
]

export const CATEGORY_BADGE_CLASSES: Record<TaskCategory, string> = {
  Study: 'border-cyan-400/45 bg-cyan-500/15 text-cyan-200',
  Personal: 'border-slate-500/50 bg-slate-700/40 text-slate-100',
  Fitness: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200',
  Project: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
}

export const PRIORITY_BADGE_CLASSES: Record<TaskPriority, string> = {
  High: 'border-red-400/50 bg-red-500/15 text-red-200',
  Medium: 'border-amber-400/50 bg-amber-500/15 text-amber-200',
  Low: 'border-slate-500/50 bg-slate-800 text-slate-200',
}

export function getTodayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function shiftDateISO(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d + deltaDays)
  const yy = dt.getFullYear()
  const mm = String(dt.getMonth() + 1).padStart(2, '0')
  const dd = String(dt.getDate()).padStart(2, '0')
  return `${yy}-${mm}-${dd}`
}

export function formatReadableDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function createDefaultRoutine(): RoutineBlock[] {
  return [
    {
      id: 'rt-wake',
      timeLabel: '5:30 AM',
      title: 'Wake Up',
      description: 'Hydrate, stretch, and start fresh with zero phone scroll.',
      completed: false,
    },
    {
      id: 'rt-jog',
      timeLabel: '5:45 AM – 7:30 AM',
      title: 'Morning Jogging',
      description: 'Outdoor run, cool-down stretches, and stamina work.',
      completed: false,
    },
    {
      id: 'rt-breakfast',
      timeLabel: '7:30 AM – 8:00 AM',
      title: 'Bath & Breakfast',
      description: 'Refuel and get ready for the day.',
      completed: false,
    },
    {
      id: 'rt-plan',
      timeLabel: '8:00 AM – 8:30 AM',
      title: 'Morning Planning Window',
      description: 'Lock Top 3 non-negotiable priorities and review schedule.',
      isPlanningWindow: true,
      completed: false,
    },
    {
      id: 'rt-college',
      timeLabel: '8:30 AM – 4:00 PM',
      title: 'College',
      description: 'Lectures, labs, and focused coursework.',
      completed: false,
    },
    {
      id: 'rt-badminton',
      timeLabel: '6:00 PM – 7:30 PM',
      title: 'Badminton / Sports',
      description: 'High-energy evening cardio and match play.',
      completed: false,
    },
  ]
}

export function createSeedPlannerState(): PlannerState {
  const today = getTodayISO()
  const yesterday = shiftDateISO(today, -1)
  const tomorrow = shiftDateISO(today, 1)
  const now = new Date().toISOString()

  const todayRoutine = createDefaultRoutine().map((block) =>
    block.id === 'rt-wake' || block.id === 'rt-jog' || block.id === 'rt-breakfast'
      ? { ...block, completed: true }
      : block,
  )

  const yesterdayRoutine = createDefaultRoutine().map((block) => ({
    ...block,
    completed: true,
  }))

  const tasks: PlannerTask[] = [
    {
      id: 'task-seed-1',
      date: today,
      title: 'Revise Binary Tree Traversals (DFS & BFS)',
      timeSlot: '7:45 PM – 9:00 PM',
      category: 'Study',
      priority: 'High',
      isTop3: true,
      completed: false,
      createdAt: now,
    },
    {
      id: 'task-seed-2',
      date: today,
      title: 'Complete LifeOS Money Manager & Planner checks',
      timeSlot: '4:15 PM – 5:15 PM',
      category: 'Project',
      priority: 'High',
      isTop3: true,
      completed: true,
      createdAt: now,
    },
    {
      id: 'task-seed-3',
      date: today,
      title: 'Solve 3 LeetCode Easy/Medium recursion problems',
      timeSlot: '9:00 PM – 10:30 PM',
      category: 'Study',
      priority: 'High',
      isTop3: true,
      completed: false,
      createdAt: now,
    },
    {
      id: 'task-seed-4',
      date: today,
      title: 'Log daily expenses in Money Manager',
      timeSlot: 'Anytime',
      category: 'Personal',
      priority: 'Medium',
      isTop3: false,
      completed: true,
      createdAt: now,
    },
    {
      id: 'task-seed-5',
      date: today,
      title: 'Stretch calves & shoulders post-badminton',
      timeSlot: '7:30 PM',
      category: 'Fitness',
      priority: 'Low',
      isTop3: false,
      completed: false,
      createdAt: now,
    },
    {
      id: 'task-seed-6',
      date: yesterday,
      title: 'Finish DBMS normalization notes',
      timeSlot: '7:45 PM – 9:00 PM',
      category: 'Study',
      priority: 'High',
      isTop3: true,
      completed: true,
      createdAt: now,
    },
    {
      id: 'task-seed-7',
      date: tomorrow,
      title: 'Prepare lab record printouts before college',
      timeSlot: '8:00 AM – 8:30 AM',
      category: 'Study',
      priority: 'Medium',
      isTop3: false,
      completed: false,
      createdAt: now,
    },
  ]

  return {
    tasks,
    routinesByDate: {
      [today]: todayRoutine,
      [yesterday]: yesterdayRoutine,
    },
  }
}
