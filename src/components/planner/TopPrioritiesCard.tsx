import { CheckCircle2, Circle, Flame, Star } from 'lucide-react'
import {
  CATEGORY_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
} from '../../data/plannerConstants'
import { isTaskCompleted } from '../../utils/plannerStats'
import type { PlannerTask } from '../../types/planner'

interface TopPrioritiesCardProps {
  top3Tasks: PlannerTask[]
  onToggleComplete: (id: string) => void
  onToggleTop3: (id: string) => void
}

export function TopPrioritiesCard({
  top3Tasks,
  onToggleComplete,
  onToggleTop3,
}: TopPrioritiesCardProps) {
  const slots = [0, 1, 2]
  const doneCount = top3Tasks.filter(isTaskCompleted).length

  return (
    <section
      aria-label="Top 3 Non-Negotiable Priorities"
      className="relative overflow-hidden rounded-2xl border border-emerald-400/45 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      <div
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-400"
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-400/50 bg-emerald-500/20 text-emerald-300">
            <Flame className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-white sm:text-lg">
              Top 3 Non-Negotiable Priorities
            </h2>
            <p className="text-xs text-slate-300">
              Lock the 3 outcomes that make today a win.
            </p>
          </div>
        </div>

        <span className="rounded-full border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 tabular-nums">
          {doneCount} / 3 Completed
        </span>
      </div>

      <div className="grid gap-3 md:grid-cols-3">
        {slots.map((slotIndex) => {
          const task = top3Tasks[slotIndex]
          if (!task) {
            return (
              <div
                key={`empty-${slotIndex}`}
                className="flex min-h-[104px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-600 bg-slate-950/60 px-4 py-5 text-center"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Priority #{slotIndex + 1}
                </span>
                <p className="mt-1 text-xs text-slate-400">
                  Pin a task below to fill this slot
                </p>
              </div>
            )
          }

          return (
            <article
              key={task.id}
              className={`flex min-h-[104px] flex-col justify-between gap-3 rounded-xl border p-4 transition-all ${
                task.completed
                  ? 'border-emerald-500/40 bg-emerald-950/30'
                  : 'border-slate-600 bg-slate-950/90 hover:border-cyan-400/60'
              }`}
            >
              <div className="flex items-start gap-2.5">
                <button
                  type="button"
                  onClick={() => onToggleComplete(task.id)}
                  aria-label={
                    task.completed
                      ? `Mark "${task.title}" incomplete`
                      : `Mark "${task.title}" complete`
                  }
                  className="mt-0.5 shrink-0 focus:outline-none"
                >
                  {task.completed ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                  ) : (
                    <Circle className="h-5 w-5 text-slate-300 hover:text-emerald-300" />
                  )}
                </button>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                      #{slotIndex + 1} · {task.timeSlot}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleTop3(task.id)}
                      title="Unpin from Top 3"
                      aria-label={`Unpin ${task.title} from Top 3`}
                      className="rounded-md p-0.5 text-amber-300 hover:bg-slate-800"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-300" />
                    </button>
                  </div>
                  <p
                    className={`mt-1 text-sm font-semibold leading-snug ${
                      task.completed
                        ? 'text-slate-300 line-through'
                        : 'text-white'
                    }`}
                  >
                    {task.title}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 pl-7">
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${CATEGORY_BADGE_CLASSES[task.category]}`}
                >
                  {task.category}
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${PRIORITY_BADGE_CLASSES[task.priority]}`}
                >
                  {task.priority}
                </span>
              </div>
            </article>
          )
        })}
      </div>
    </section>
  )
}
