import { useState } from 'react'
import { Check, Loader2, Sparkles, X } from 'lucide-react'
import {
  callGeminiText,
  isAiProxyAvailable,
  stripMarkdownJsonFences,
} from '../../services/aiProxy'
import type {
  RoutineBlock,
  TaskCategory,
  TaskPriority,
} from '../../types/planner'

export interface SuggestedScheduledTask {
  title: string
  timeSlot: string
  category: TaskCategory
  priority: TaskPriority
}

interface AiAutoScheduleModalProps {
  open: boolean
  routineBlocks: RoutineBlock[]
  onClose: () => void
  onApplyTasks: (tasks: SuggestedScheduledTask[]) => void
}

function fallbackSchedule(
  rawLines: string[],
): SuggestedScheduledTask[] {
  const openSlots = [
    '4:15 PM – 5:00 PM',
    '5:00 PM – 5:45 PM',
    '7:45 PM – 8:45 PM',
    '8:45 PM – 9:45 PM',
    '9:45 PM – 10:30 PM',
  ]
  return rawLines.slice(0, 8).map((line, idx) => ({
    title: line.replace(/^[-*•\d.]+\s*/, '').trim(),
    timeSlot: openSlots[idx] ?? 'Anytime',
    category: /code|project|build|api|app/i.test(line)
      ? 'Project'
      : /run|gym|stretch|sport|walk/i.test(line)
        ? 'Fitness'
        : /study|read|dsa|exam|notes|revise/i.test(line)
          ? 'Study'
          : 'Personal',
    priority: idx < 2 ? 'High' : 'Medium',
  }))
}

export function AiAutoScheduleModal({
  open,
  routineBlocks,
  onClose,
  onApplyTasks,
}: AiAutoScheduleModalProps) {
  const [rawInput, setRawInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<SuggestedScheduledTask[]>([])
  const [error, setError] = useState<string | null>(null)

  if (!open) return null

  const handleGenerate = async () => {
    const lines = rawInput
      .split(/\r?\n|,/)
      .map((l) => l.trim())
      .filter(Boolean)
    if (lines.length === 0) {
      setError('Paste at least one task first.')
      return
    }
    setError(null)
    setLoading(true)

    try {
      if (isAiProxyAvailable()) {
        const busySummary = routineBlocks
          .map((b) => `${b.timeLabel}: ${b.title}`)
          .join('\n')
        const prompt = `Fixed daily routine (DO NOT overlap these busy times):
${busySummary}

Rough tasks to fit into open slots:
${lines.map((l) => `- ${l}`).join('\n')}

Return ONLY valid JSON array of objects:
[{ "title": "...", "timeSlot": "e.g. 4:15 PM – 5:00 PM", "category": "Study"|"Personal"|"Fitness"|"Project", "priority": "High"|"Medium"|"Low" }]`

        const raw = await callGeminiText(prompt, {
          json: true,
          temperature: 0.25,
          systemInstruction:
            'You are a pragmatic day-planning scheduler. Place tasks strictly into open gaps between fixed routine blocks.',
        })
        const parsed = JSON.parse(
          stripMarkdownJsonFences(raw),
        ) as SuggestedScheduledTask[]
        if (Array.isArray(parsed) && parsed.length > 0) {
          setSuggestions(parsed.slice(0, 10))
          return
        }
      }
      setSuggestions(fallbackSchedule(lines))
    } catch (err) {
      setError(
        err instanceof Error
          ? `${err.message} — generated open-slot suggestions locally.`
          : 'Could not reach AI — generated suggestions locally.',
      )
      setSuggestions(fallbackSchedule(lines))
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="AI Auto-Schedule"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              AI Auto-Schedule
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close auto-schedule"
            className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-xs text-slate-400">
            Paste rough tasks below. Gemini fits them into open gaps between
            your fixed routine blocks.
          </p>

          <textarea
            rows={4}
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder={
              'Revise Graphs notes\nBuild Supabase sync check\nCall mom\nStretch shoulders'
            }
            className="w-full resize-none rounded-lg border border-[#263042] bg-[#0d1118] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
          />

          <div className="flex items-center justify-between gap-2">
            {error ? (
              <p className="text-xs text-amber-300">{error}</p>
            ) : (
              <span className="text-[11px] text-slate-500">
                Avoids {routineBlocks.length} fixed routine blocks
              </span>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleGenerate()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
            >
              {loading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              Suggest Slots
            </button>
          </div>

          {suggestions.length > 0 && (
            <div className="space-y-3 border-t border-[#1e2634] pt-4">
              <ul className="max-h-56 space-y-2 overflow-y-auto">
                {suggestions.map((s, idx) => (
                  <li
                    key={`${s.title}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#1e2634] bg-[#0d1118] px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-100">
                        {s.title}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {s.category} · {s.priority}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                      {s.timeSlot}
                    </span>
                  </li>
                ))}
              </ul>

              <button
                type="button"
                onClick={() => {
                  onApplyTasks(suggestions)
                  setSuggestions([])
                  setRawInput('')
                  onClose()
                }}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-emerald-500 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" />
                Apply {suggestions.length} Scheduled Tasks
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
