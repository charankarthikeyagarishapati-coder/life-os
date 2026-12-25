import { createSeedCourses } from '../data/tutorConstants'
import type { Course, RevisionCard } from '../types/tutor'
import { emitSyncDirty } from './syncBus'

const STORAGE_KEYS = {
  courses: 'lifeos.tutor.courses.v1',
  revisionCards: 'lifeos.tutor.revision.v1',
  activeCourseId: 'lifeos.tutor.activeCourseId.v1',
} as const

export interface TutorStorageService {
  loadCourses(): Course[]
  saveCourses(courses: Course[]): void
  loadRevisionCards(): RevisionCard[]
  saveRevisionCards(cards: RevisionCard[]): void
  loadActiveCourseId(courses: Course[]): string
  saveActiveCourseId(courseId: string): void
  resetToSeed(): {
    courses: Course[]
    revisionCards: RevisionCard[]
    activeCourseId: string
  }
}

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export const tutorStorage: TutorStorageService = {
  loadCourses(): Course[] {
    const raw = localStorage.getItem(STORAGE_KEYS.courses)
    const parsed = safeParse<Course[]>(raw)
    if (raw !== null && Array.isArray(parsed) && parsed.length > 0) {
      return parsed
    }
    const seed = createSeedCourses()
    this.saveCourses(seed)
    return seed
  },

  saveCourses(courses: Course[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.courses, JSON.stringify(courses))
      emitSyncDirty('tutor-courses')
    } catch {
      // Ignore storage quota issues
    }
  },

  loadRevisionCards(): RevisionCard[] {
    const raw = localStorage.getItem(STORAGE_KEYS.revisionCards)
    const parsed = safeParse<RevisionCard[]>(raw)
    if (raw !== null && Array.isArray(parsed)) {
      return parsed
    }
    this.saveRevisionCards([])
    return []
  },

  saveRevisionCards(cards: RevisionCard[]): void {
    try {
      localStorage.setItem(STORAGE_KEYS.revisionCards, JSON.stringify(cards))
      emitSyncDirty('tutor-vault')
    } catch {
      // Ignore storage quota issues
    }
  },

  loadActiveCourseId(courses: Course[]): string {
    const stored = localStorage.getItem(STORAGE_KEYS.activeCourseId)
    if (stored && courses.some((c) => c.id === stored)) {
      return stored
    }
    return courses[0]?.id ?? ''
  },

  saveActiveCourseId(courseId: string): void {
    try {
      localStorage.setItem(STORAGE_KEYS.activeCourseId, courseId)
      emitSyncDirty('tutor-courses')
    } catch {
      // Ignore storage quota issues
    }
  },

  resetToSeed() {
    const courses = createSeedCourses()
    const revisionCards: RevisionCard[] = []
    const activeCourseId = courses[0]?.id ?? ''
    this.saveCourses(courses)
    this.saveRevisionCards(revisionCards)
    this.saveActiveCourseId(activeCourseId)
    return { courses, revisionCards, activeCourseId }
  },
}
