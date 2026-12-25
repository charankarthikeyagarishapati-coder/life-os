import { useState } from 'react'
import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Pencil,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react'
import type { RoutineBlock } from '../../types/planner'

interface DailyRoutineTimelineProps {
  blocks: RoutineBlock[]
  onToggleBlock: (blockId: string) => void
  onUpdateBlock: (blockId: string, timeLabel: string, title: string) => void
  onResetRoutine: () => void
}

export function DailyRoutineTimeline({
  blocks,
  onToggleBlock,
  onUpdateBlock,
  onResetRoutine,
}: DailyRoutineTimelineProps) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draftTime, setDraftTime] = useState('')
  const [draftTitle, setDraftTitle] = useState('')

  const doneCount = blocks.filter((b) => b.completed).length

  const startEdit = (block: RoutineBlock) => {
    setEditingId(block.id)
    setDraftTime(block.timeLabel)
    setDraftTitle(block.title)
  }

  const saveEdit = () => {
    if (editingId && draftTime.trim() && draftTitle.trim()) {
      onUpdateBlock(editingId, draftTime.trim(), draftTitle.trim())
    }
    setEditingId(null)
  }

  return (
    <section
      aria-label="Fixed Daily Routine Timeline"
      className="space-y-4 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white">
            <Clock className="h-4 w-4 text-cyan-400" />
            Fixed Daily Routine
          </h2>
          <p className="text-xs text-slate-300">
            {doneCount}/{blocks.length} routine blocks checked off
          </p>
        </div>

        <button
          type="button"
          onClick={onResetRoutine}
          title="Restore default routine blocks for this day"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-slate-400 hover:text-white"
        >
          <RotateCcw className="h-3 w-3" />
          Default
        </button>
      </div>

      <ol className="space-y-2.5">
        {blocks.map((block) => {
          const isEditing = editingId === block.id
          const isPlanning = Boolean(block.isPlanningWindow)

          const cardClass = isPlanning
            ? 'border-cyan-400/80 bg-gradient-to-r from-emerald-500/15 via-slate-950 to-cyan-500/15 ring-1 ring-inset ring-emerald-400/35 shadow-lg shadow-cyan-500/10'
            : block.completed
              ? 'border-emerald-500/35 bg-emerald-950/25'
              : 'border-slate-700 bg-slate-950/85 hover:border-slate-500'

          return (
            <li
              key={block.id}
              className={`rounded-xl border p-3.5 transition-all ${cardClass}`}
            >
              {isEditing ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={draftTime}
                    onChange={(e) => setDraftTime(e.target.value)}
                    aria-label="Edit time label"
                    className="w-full rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-cyan-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={draftTitle}
                    onChange={(e) => setDraftTitle(e.target.value)}
                    aria-label="Edit routine title"
                    className="w-full rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1.5 text-sm font-semibold text-white focus:border-cyan-400 focus:outline-none"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-xs font-semibold text-slate-200"
                    >
                      <X className="h-3 w-3" />
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={saveEdit}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1 text-xs font-bold text-slate-950"
                    >
                      <Check className="h-3 w-3" />
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    onClick={() => onToggleBlock(block.id)}
                    aria-label={
                      block.completed
                        ? `Uncheck ${block.title}`
                        : `Check off ${block.title}`
                    }
                    className="mt-0.5 shrink-0 focus:outline-none"
                  >
                    {block.completed ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                    ) : (
                      <Circle
                        className={`h-5 w-5 ${
                          isPlanning ? 'text-cyan-300' : 'text-slate-300'
                        }`}
                      />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          isPlanning ? 'text-emerald-300' : 'text-cyan-300'
                        }`}
                      >
                        {block.timeLabel}
                      </span>
                      {isPlanning && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/60 bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-emerald-100">
                          <Sparkles className="h-3 w-3" />
                          Active Planning Slot
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-0.5 text-sm font-bold ${
                        block.completed
                          ? 'text-slate-300 line-through'
                          : 'text-white'
                      }`}
                    >
                      {block.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-300">
                      {block.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => startEdit(block)}
                    aria-label={`Edit ${block.title}`}
                    title="Edit block"
                    className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-cyan-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ol>
    </section>
  )
}
