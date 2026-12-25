import { useState } from 'react'
import { Plus, Star } from 'lucide-react'
import {
  TASK_CATEGORIES,
  TASK_PRIORITIES,
  TIME_SLOT_PRESETS,
} from '../../data/plannerConstants'
import type { TaskCategory, TaskPriority } from '../../types/planner'

interface AddTaskPanelProps {
  top3Count: number
  onAddTask: (task: {
    title: string
    timeSlot: string
    category: TaskCategory
    priority: TaskPriority
    isTop3: boolean
  }) => void
}

export function AddTaskPanel({ top3Count, onAddTask }: AddTaskPanelProps) {
  const [title, setTitle] = useState('')
  const [timeSlot, setTimeSlot] = useState('Anytime')
  const [category, setCategory] = useState<TaskCategory>('Study')
  const [priority, setPriority] = useState<TaskPriority>('High')
  const [isTop3, setIsTop3] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const top3Full = top3Count >= 3

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) {
      setError('Enter a task title first.')
      return
    }
    onAddTask({
      title: cleanTitle,
      timeSlot: timeSlot.trim() || 'Anytime',
      category,
      priority,
      isTop3: isTop3 && !top3Full,
    })
    setTitle('')
    setIsTop3(false)
    setError(null)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-white">Add Task</h2>
        <span className="text-xs font-medium text-slate-300">
          {top3Full
            ? 'Top 3 slots are full — unpin one to replace.'
            : `${3 - top3Count} Top 3 slot${3 - top3Count === 1 ? '' : 's'} available`}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <input
          type="text"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (error) setError(null)
          }}
          placeholder="What needs to get done?"
          aria-label="Task title"
          className="rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm font-medium text-slate-50 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25 sm:col-span-2 lg:col-span-4"
        />

        <div className="sm:col-span-2">
          <input
            type="text"
            list="planner-time-slots"
            value={timeSlot}
            onChange={(e) => setTimeSlot(e.target.value)}
            placeholder="Time slot or Anytime"
            aria-label="Time slot"
            className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <datalist id="planner-time-slots">
            {TIME_SLOT_PRESETS.map((slot) => (
              <option key={slot} value={slot} />
            ))}
          </datalist>
        </div>

        <select
          aria-label="Task category"
          value={category}
          onChange={(e) => setCategory(e.target.value as TaskCategory)}
          className="rounded-xl border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
        >
          {TASK_CATEGORIES.map((cat) => (
            <option key={cat} value={cat} className="bg-slate-900">
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Task priority"
          value={priority}
          onChange={(e) => setPriority(e.target.value as TaskPriority)}
          className="rounded-xl border border-slate-600 bg-slate-950 px-3 py-2.5 text-sm font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
        >
          {TASK_PRIORITIES.map((p) => (
            <option key={p} value={p} className="bg-slate-900">
              {p} Priority
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label
          className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
            top3Full
              ? 'cursor-not-allowed border-slate-800 bg-slate-950/60 text-slate-400'
              : isTop3
                ? 'cursor-pointer border-amber-400/60 bg-amber-500/15 text-amber-200'
                : 'cursor-pointer border-slate-700 bg-slate-950 text-slate-200 hover:border-amber-400/50'
          }`}
        >
          <input
            type="checkbox"
            checked={isTop3 && !top3Full}
            disabled={top3Full}
            onChange={(e) => setIsTop3(e.target.checked)}
            className="h-3.5 w-3.5 accent-amber-400"
          />
          <Star className="h-3.5 w-3.5 text-amber-300" />
          Pin to Top 3 Non-Negotiables
        </label>

        <button
          type="submit"
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-400 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors hover:bg-emerald-300"
        >
          <Plus className="h-4 w-4" />
          Add Task
        </button>
      </div>

      {error && <p className="text-xs font-semibold text-red-300">{error}</p>}
    </form>
  )
}
