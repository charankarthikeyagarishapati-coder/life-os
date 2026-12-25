import { useState } from 'react'
import { CheckCircle2, Circle, Star, Trash2 } from 'lucide-react'
import {
  CATEGORY_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
} from '../../data/plannerConstants'
import type { PlannerTask } from '../../types/planner'

interface DayTasksListProps {
  tasks: PlannerTask[]
  top3Count: number
  onToggleComplete: (id: string) => void
  onToggleTop3: (id: string) => void
  onDeleteTask: (id: string) => void
}

export function DayTasksList({
  tasks,
  top3Count,
  onToggleComplete,
  onToggleTop3,
  onDeleteTask,
}: DayTasksListProps) {
  const [filter, setFilter] = useState<'all' | 'open' | 'done'>('all')

  const visibleTasks = tasks.filter((t) => {
    if (filter === 'open') return !t.completed
    if (filter === 'done') return t.completed
    return true
  })

  return (
    <section
      aria-label="Scheduled tasks list"
      className="space-y-4 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <h2 className="text-base font-bold text-white">
          Tasks ({tasks.length})
        </h2>

        <div className="inline-flex rounded-lg border border-slate-700 bg-slate-950 p-0.5">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'open', label: 'Open' },
              { id: 'done', label: 'Done' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-md px-3 py-1 text-xs font-bold transition-colors ${
                filter === tab.id
                  ? 'bg-cyan-400 text-slate-950'
                  : 'text-slate-200 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {visibleTasks.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-8 text-center text-sm font-medium text-slate-300">
          No tasks in this view. Add one above or switch days.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {visibleTasks.map((task) => {
            const canPin = task.isTop3 || top3Count < 3
            return (
              <li
                key={task.id}
                className={`flex flex-col gap-3 rounded-xl border p-3.5 transition-all sm:flex-row sm:items-center sm:justify-between ${
                  task.completed
                    ? 'border-emerald-500/35 bg-emerald-950/20'
                    : 'border-slate-700 bg-slate-950/90 hover:border-slate-500'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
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

                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold ${
                        task.completed
                          ? 'text-slate-300 line-through'
                          : 'text-white'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <span className="rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[11px] font-medium text-cyan-200">
                        {task.timeSlot}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${CATEGORY_BADGE_CLASSES[task.category]}`}
                      >
                        {task.category}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${PRIORITY_BADGE_CLASSES[task.priority]}`}
                      >
                        {task.priority}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                  <button
                    type="button"
                    disabled={!canPin}
                    onClick={() => onToggleTop3(task.id)}
                    title={
                      task.isTop3
                        ? 'Unpin from Top 3'
                        : canPin
                          ? 'Pin to Top 3'
                          : 'Top 3 is full'
                    }
                    aria-label={
                      task.isTop3
                        ? `Unpin ${task.title}`
                        : `Pin ${task.title} to Top 3`
                    }
                    className={`rounded-lg border p-1.5 transition-colors ${
                      task.isTop3
                        ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                        : canPin
                          ? 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400/50 hover:text-amber-200'
                          : 'cursor-not-allowed border-slate-800 bg-slate-950 text-slate-500'
                    }`}
                  >
                    <Star
                      className={`h-4 w-4 ${task.isTop3 ? 'fill-amber-300' : ''}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onDeleteTask(task.id)}
                    aria-label={`Delete ${task.title}`}
                    title="Delete task"
                    className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition-colors hover:border-red-400/50 hover:bg-red-500/15 hover:text-red-300"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
