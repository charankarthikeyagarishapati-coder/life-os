import { createDefaultRoutine } from '../data/plannerConstants'
import type { RoutineBlock, TaskCategory, TaskPriority } from '../types/planner'
import { emitSyncDirty } from './syncBus'

export type RoutineTemplateId = 'college' | 'weekend' | 'exam'

export interface RoutineTemplate {
  id: RoutineTemplateId
  name: string
  description: string
  blocks: RoutineBlock[]
}

export interface BacklogItem {
  id: string
  title: string
  category: TaskCategory
  priority: TaskPriority
  createdAt: string
}

export interface ExtraHabitFlags {
  deepWork?: boolean
  tutorStep?: boolean
}

export interface WorkspaceMetaState {
  routineTemplates: Record<RoutineTemplateId, RoutineTemplate>
  backlog: BacklogItem[]
  rolledOverTaskIds: string[]
  focusMinutesByDate: Record<string, number>
  restDayByDate: Record<string, boolean>
  reflectionByDate: Record<string, string>
  extraHabitsByDate: Record<string, ExtraHabitFlags>
}

export const WORKSPACE_META_STORAGE_KEY = 'lifeos.workspace.meta.v1'
export const PLANNER_META_ROW_KEY = '__lifeos_meta__'

export function createDefaultTemplates(): Record<RoutineTemplateId, RoutineTemplate> {
  return {
    college: {
      id: 'college',
      name: 'College Day',
      description: 'Standard weekday schedule with classes and evening sports.',
      blocks: createDefaultRoutine(),
    },
    weekend: {
      id: 'weekend',
      name: 'Weekend',
      description: 'Lighter morning pace with longer project and recovery blocks.',
      blocks: [
        {
          id: 'wk-wake',
          timeLabel: '6:30 AM',
          title: 'Wake Up & Hydrate',
          description: 'Slow start, water, and light mobility.',
          completed: false,
        },
        {
          id: 'wk-jog',
          timeLabel: '7:00 AM – 8:00 AM',
          title: 'Morning Jogging',
          description: 'Easy endurance run or long outdoor walk.',
          completed: false,
        },
        {
          id: 'wk-breakfast',
          timeLabel: '8:00 AM – 9:00 AM',
          title: 'Bath & Breakfast',
          description: 'Relaxed breakfast and coffee.',
          completed: false,
        },
        {
          id: 'wk-plan',
          timeLabel: '9:00 AM – 9:30 AM',
          title: 'Weekly Reset & Planning',
          description: 'Review week goals, finances, and backlog inbox.',
          isPlanningWindow: true,
          completed: false,
        },
        {
          id: 'wk-build',
          timeLabel: '10:00 AM – 1:00 PM',
          title: 'Deep Work / Side Projects',
          description: 'Uninterrupted build or revision session.',
          completed: false,
        },
        {
          id: 'wk-sports',
          timeLabel: '5:30 PM – 7:00 PM',
          title: 'Badminton / Sports',
          description: 'Fun match play and active recovery.',
          completed: false,
        },
      ],
    },
    exam: {
      id: 'exam',
      name: 'Exam Prep',
      description: 'High-focus revision blocks with scheduled breaks and recall.',
      blocks: [
        {
          id: 'ex-wake',
          timeLabel: '5:30 AM',
          title: 'Wake Up',
          description: 'Hydrate and review flashcards for 10 mins.',
          completed: false,
        },
        {
          id: 'ex-jog',
          timeLabel: '5:45 AM – 6:30 AM',
          title: 'Morning Jogging',
          description: 'Crisp cardio to wake up memory & focus.',
          completed: false,
        },
        {
          id: 'ex-plan',
          timeLabel: '7:00 AM – 7:30 AM',
          title: 'Exam Topic Planning',
          description: 'Pick 3 high-yield topics for today.',
          isPlanningWindow: true,
          completed: false,
        },
        {
          id: 'ex-block1',
          timeLabel: '8:00 AM – 12:00 PM',
          title: 'Deep Study Block I',
          description: 'Hardest concepts, active recall, past papers.',
          completed: false,
        },
        {
          id: 'ex-block2',
          timeLabel: '2:00 PM – 5:30 PM',
          title: 'Deep Study Block II',
          description: 'Problem solving and Revision Vault review.',
          completed: false,
        },
        {
          id: 'ex-sports',
          timeLabel: '6:00 PM – 7:00 PM',
          title: 'Badminton / Walk',
          description: 'Clear your head before evening review.',
          completed: false,
        },
      ],
    },
  }
}

export function createDefaultWorkspaceMeta(): WorkspaceMetaState {
  return {
    routineTemplates: createDefaultTemplates(),
    backlog: [
      {
        id: 'bl-1',
        title: 'Clean up old screenshots & project PDFs',
        category: 'Personal',
        priority: 'Low',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'bl-2',
        title: 'Read System Design caching summary',
        category: 'Study',
        priority: 'Medium',
        createdAt: new Date().toISOString(),
      },
    ],
    rolledOverTaskIds: [],
    focusMinutesByDate: {},
    restDayByDate: {},
    reflectionByDate: {},
    extraHabitsByDate: {},
  }
}

export const workspaceMetaStorage = {
  load(): WorkspaceMetaState {
    try {
      const raw = localStorage.getItem(WORKSPACE_META_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WorkspaceMetaState>
        const fallback = createDefaultWorkspaceMeta()
        return {
          routineTemplates: parsed.routineTemplates ?? fallback.routineTemplates,
          backlog: Array.isArray(parsed.backlog) ? parsed.backlog : fallback.backlog,
          rolledOverTaskIds: Array.isArray(parsed.rolledOverTaskIds)
            ? parsed.rolledOverTaskIds
            : [],
          focusMinutesByDate: parsed.focusMinutesByDate ?? {},
          restDayByDate: parsed.restDayByDate ?? {},
          reflectionByDate: parsed.reflectionByDate ?? {},
          extraHabitsByDate: parsed.extraHabitsByDate ?? {},
        }
      }
    } catch {
      // Fallback safely
    }
    const seed = createDefaultWorkspaceMeta()
    this.save(seed)
    return seed
  },

  save(state: WorkspaceMetaState): void {
    try {
      localStorage.setItem(WORKSPACE_META_STORAGE_KEY, JSON.stringify(state))
      emitSyncDirty('planner')
    } catch {
      // Ignore storage quota issues
    }
  },

  addFocusMinutes(date: string, minutes: number): WorkspaceMetaState {
    const cur = this.load()
    const next: WorkspaceMetaState = {
      ...cur,
      focusMinutesByDate: {
        ...cur.focusMinutesByDate,
        [date]: (cur.focusMinutesByDate[date] ?? 0) + minutes,
      },
      extraHabitsByDate: {
        ...cur.extraHabitsByDate,
        [date]: {
          ...cur.extraHabitsByDate[date],
          deepWork: true,
        },
      },
    }
    this.save(next)
    return next
  },

  markTutorStepCompleted(date: string): WorkspaceMetaState {
    const cur = this.load()
    const next: WorkspaceMetaState = {
      ...cur,
      extraHabitsByDate: {
        ...cur.extraHabitsByDate,
        [date]: {
          ...cur.extraHabitsByDate[date],
          tutorStep: true,
        },
      },
    }
    this.save(next)
    return next
  },

  setRestDay(date: string, isRestDay: boolean): WorkspaceMetaState {
    const cur = this.load()
    const next: WorkspaceMetaState = {
      ...cur,
      restDayByDate: { ...cur.restDayByDate, [date]: isRestDay },
    }
    this.save(next)
    return next
  },

  setReflection(date: string, reflection: string): WorkspaceMetaState {
    const cur = this.load()
    const next: WorkspaceMetaState = {
      ...cur,
      reflectionByDate: { ...cur.reflectionByDate, [date]: reflection },
    }
    this.save(next)
    return next
  },

  toggleExtraHabit(
    date: string,
    habit: keyof ExtraHabitFlags,
    value: boolean,
  ): WorkspaceMetaState {
    const cur = this.load()
    const next: WorkspaceMetaState = {
      ...cur,
      extraHabitsByDate: {
        ...cur.extraHabitsByDate,
        [date]: { ...cur.extraHabitsByDate[date], [habit]: value },
      },
    }
    this.save(next)
    return next
  },
}
