export type SportIntensity = 'Light' | 'Moderate' | 'Intense'

export interface JoggingLog {
  completed: boolean
  durationMin: number
  distanceKm: number
}

export interface BadmintonLog {
  completed: boolean
  durationMin: number
  intensity: SportIntensity
}

export interface DailyHabitLog {
  date: string // YYYY-MM-DD
  jogging: JoggingLog
  badminton: BadmintonLog
  waterMl: number // Daily goal: 3000 ml (3.0 L)
  sleepHours: number // 4 to 10 in 0.5 steps
  focusScore: number // 1 to 5
}

export type ProductivityLogsMap = Record<string, DailyHabitLog>
