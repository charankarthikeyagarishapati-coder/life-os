import type {
  DailyHabitLog,
  ProductivityLogsMap,
  SportIntensity,
} from '../types/productivity'

export const WATER_GOAL_ML = 3000

export const SPORT_INTENSITIES: SportIntensity[] = [
  'Light',
  'Moderate',
  'Intense',
]

export const FOCUS_LABELS: Record<number, string> = {
  1: 'Drained',
  2: 'Low',
  3: 'Steady',
  4: 'Sharp',
  5: 'Peak Flow',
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

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function createEmptyLog(date: string): DailyHabitLog {
  return {
    date,
    jogging: { completed: false, durationMin: 0, distanceKm: 0 },
    badminton: { completed: false, durationMin: 0, intensity: 'Moderate' },
    waterMl: 0,
    sleepHours: 7,
    focusScore: 3,
  }
}

/** Counts how many of the 5 core daily habits were completed (0 to 5). */
export function calculateHabitScore(log: DailyHabitLog | undefined): number {
  if (!log) return 0
  let score = 0
  if (log.jogging.completed) score += 1
  if (log.badminton.completed) score += 1
  if (log.waterMl >= WATER_GOAL_ML) score += 1
  if (log.sleepHours >= 7) score += 1
  if (log.focusScore >= 4) score += 1
  return score
}

export function getActiveMinutes(log: DailyHabitLog | undefined): number {
  if (!log) return 0
  const jogMin = log.jogging.completed ? Math.max(0, log.jogging.durationMin) : 0
  const badMin = log.badminton.completed
    ? Math.max(0, log.badminton.durationMin)
    : 0
  return jogMin + badMin
}

/**
 * Active day threshold: >= 3 of 5 habits completed counts toward streak.
 */
export function computeStreaks(
  logs: ProductivityLogsMap,
  todayISO: string,
): { currentStreak: number; bestStreak: number } {
  const isActive = (iso: string) => calculateHabitScore(logs[iso]) >= 3

  // Current streak counting backwards from today (if today isn't done yet, check yesterday)
  let currentStreak = 0
  let cursor = isActive(todayISO) ? todayISO : shiftDateISO(todayISO, -1)
  for (let i = 0; i < 60; i++) {
    if (isActive(cursor)) {
      currentStreak += 1
      cursor = shiftDateISO(cursor, -1)
    } else {
      break
    }
  }

  // Best streak across the last 60 days
  let bestStreak = 0
  let running = 0
  for (let i = 59; i >= 0; i--) {
    const day = shiftDateISO(todayISO, -i)
    if (isActive(day)) {
      running += 1
      if (running > bestStreak) bestStreak = running
    } else {
      running = 0
    }
  }

  return { currentStreak, bestStreak }
}

export function createSeedProductivityLogs(): ProductivityLogsMap {
  const today = getTodayISO()

  // 14 days of realistic sample history (oldest -> today) showing active mins correlating with focus
  const pattern: Array<{
    jog: boolean
    jogMin: number
    jogKm: number
    bad: boolean
    badMin: number
    int: SportIntensity
    water: number
    sleep: number
    focus: number
  }> = [
    { jog: true, jogMin: 40, jogKm: 5.0, bad: true, badMin: 60, int: 'Moderate', water: 2750, sleep: 7.5, focus: 4 },
    { jog: true, jogMin: 35, jogKm: 4.5, bad: false, badMin: 0, int: 'Light', water: 2500, sleep: 6.5, focus: 3 },
    { jog: true, jogMin: 50, jogKm: 6.2, bad: true, badMin: 75, int: 'Intense', water: 3250, sleep: 8.0, focus: 5 },
    { jog: false, jogMin: 0, jogKm: 0, bad: false, badMin: 0, int: 'Light', water: 2000, sleep: 6.0, focus: 2 },
    { jog: true, jogMin: 45, jogKm: 5.5, bad: true, badMin: 60, int: 'Moderate', water: 3000, sleep: 7.5, focus: 4 },
    { jog: true, jogMin: 40, jogKm: 5.0, bad: true, badMin: 50, int: 'Moderate', water: 3000, sleep: 7.0, focus: 4 },
    { jog: false, jogMin: 0, jogKm: 0, bad: true, badMin: 45, int: 'Light', water: 2250, sleep: 6.5, focus: 3 },
    { jog: true, jogMin: 45, jogKm: 5.8, bad: true, badMin: 60, int: 'Intense', water: 3250, sleep: 7.5, focus: 5 },
    { jog: true, jogMin: 35, jogKm: 4.2, bad: false, badMin: 0, int: 'Light', water: 2500, sleep: 6.5, focus: 3 },
    { jog: true, jogMin: 50, jogKm: 6.5, bad: true, badMin: 70, int: 'Intense', water: 3000, sleep: 8.0, focus: 5 },
    { jog: true, jogMin: 40, jogKm: 5.2, bad: true, badMin: 60, int: 'Moderate', water: 3000, sleep: 7.5, focus: 4 },
    { jog: false, jogMin: 0, jogKm: 0, bad: true, badMin: 45, int: 'Moderate', water: 2750, sleep: 6.5, focus: 3 },
    { jog: true, jogMin: 55, jogKm: 7.0, bad: true, badMin: 65, int: 'Intense', water: 3250, sleep: 8.0, focus: 5 },
    { jog: true, jogMin: 45, jogKm: 5.5, bad: true, badMin: 60, int: 'Moderate', water: 2250, sleep: 7.5, focus: 4 }, // Today
  ]

  const logs: ProductivityLogsMap = {}
  const count = pattern.length

  pattern.forEach((row, idx) => {
    const daysAgo = count - 1 - idx
    const date = shiftDateISO(today, -daysAgo)
    logs[date] = {
      date,
      jogging: {
        completed: row.jog,
        durationMin: row.jogMin,
        distanceKm: row.jogKm,
      },
      badminton: {
        completed: row.bad,
        durationMin: row.badMin,
        intensity: row.int,
      },
      waterMl: row.water,
      sleepHours: row.sleep,
      focusScore: row.focus,
    }
  })

  return logs
}
