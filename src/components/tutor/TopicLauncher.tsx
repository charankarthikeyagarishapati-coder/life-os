import { useState } from 'react'
import { Loader2, Plus, Sparkles, Trash2 } from 'lucide-react'
import {
  QUICK_TOPIC_SUGGESTIONS,
  SUBJECT_BADGE_CLASSES,
  SUBJECT_TAGS,
} from '../../data/tutorConstants'
import type { Course, SubjectTag } from '../../types/tutor'

interface TopicLauncherProps {
  courses: Course[]
  activeCourseId: string
  isCreating: boolean
  onSelectCourse: (courseId: string) => void
  onCreateCourse: (topic: string, subject: SubjectTag) => Promise<void>
  onDeleteCourse: (courseId: string) => void
}

function getCourseMasteryPercent(course: Course): number {
  if (course.steps.length === 0) return 0
  const doneCount = course.steps.filter(
    (s) => s.status === 'mastered' || s.status === 'skipped',
  ).length
  return Math.round((doneCount / course.steps.length) * 100)
}

export function TopicLauncher({
  courses,
  activeCourseId,
  isCreating,
  onSelectCourse,
  onCreateCourse,
  onDeleteCourse,
}: TopicLauncherProps) {
  const [topicInput, setTopicInput] = useState('')
  const [subject, setSubject] = useState<SubjectTag>('Math')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = topicInput.trim()
    if (!clean) {
      setError('Enter any topic you want to learn from zero to pro.')
      return
    }
    setError(null)
    await onCreateCourse(clean, subject)
    setTopicInput('')
  }

  return (
    <section
      aria-label="Topic launcher and course selector"
      className="space-y-4 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      {/* New Topic Input Bar */}
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-3 lg:flex-row lg:items-center"
      >
        <div className="relative flex-1">
          <Sparkles className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-cyan-400" />
          <input
            type="text"
            value={topicInput}
            onChange={(e) => {
              setTopicInput(e.target.value)
              if (error) setError(null)
            }}
            placeholder="Start learning any topic (e.g., REST API Design, Bayes Theorem, Dynamic Programming)..."
            aria-label="Topic to learn"
            className="w-full rounded-xl border border-slate-600 bg-slate-950 py-3 pl-10 pr-4 text-sm font-medium text-slate-50 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 sm:flex-nowrap">
          <select
            aria-label="Subject tag"
            value={subject}
            onChange={(e) => setSubject(e.target.value as SubjectTag)}
            className="rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-3 text-sm font-medium text-slate-100 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
          >
            {SUBJECT_TAGS.map((tag) => (
              <option key={tag} value={tag} className="bg-slate-900 text-slate-100">
                {tag}
              </option>
            ))}
          </select>

          <button
            type="submit"
            disabled={isCreating}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-cyan-400 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isCreating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Building...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Start Course
              </>
            )}
          </button>
        </div>
      </form>

      {error && <p className="text-xs font-semibold text-red-300">{error}</p>}

      {/* Quick Suggestions */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-slate-300">Try next:</span>
        {QUICK_TOPIC_SUGGESTIONS.map((s) => (
          <button
            key={s.topic}
            type="button"
            disabled={isCreating}
            onClick={() => {
              setTopicInput(s.topic)
              setSubject(s.subject)
              setError(null)
            }}
            className="rounded-full border border-slate-600 bg-slate-950/90 px-3 py-1 text-xs font-medium text-slate-200 transition-colors hover:border-cyan-400/60 hover:text-cyan-200"
          >
            {s.topic}{' '}
            <span className="text-slate-400">· {s.subject}</span>
          </button>
        ))}
      </div>

      {/* Active Courses Switcher */}
      <div className="border-t border-slate-800 pt-4">
        <p className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Your Courses ({courses.length})
        </p>
        <div className="flex flex-wrap gap-2.5">
          {courses.map((course) => {
            const isActive = course.id === activeCourseId
            const pct = getCourseMasteryPercent(course)
            return (
              <div
                key={course.id}
                className={`group flex items-center gap-2 rounded-xl border px-3 py-2 transition-all ${
                  isActive
                    ? 'border-cyan-400/70 bg-cyan-500/15 text-white ring-1 ring-inset ring-cyan-400/30'
                    : 'border-slate-700 bg-slate-950/80 text-slate-200 hover:border-slate-500 hover:text-white'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectCourse(course.id)}
                  className="flex items-center gap-2.5 text-left focus:outline-none"
                >
                  <span className="text-sm font-semibold">{course.topic}</span>
                  <span
                    className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${SUBJECT_BADGE_CLASSES[course.subject]}`}
                  >
                    {course.subject}
                  </span>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      pct === 100 ? 'text-emerald-300' : 'text-cyan-300'
                    }`}
                  >
                    {pct}%
                  </span>
                </button>

                {courses.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCourse(course.id)}
                    aria-label={`Delete course ${course.topic}`}
                    title={`Delete ${course.topic}`}
                    className="ml-0.5 rounded-md p-1 text-slate-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
