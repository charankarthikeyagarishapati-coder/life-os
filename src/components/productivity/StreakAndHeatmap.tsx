import { lazy, useState } from 'react'
import { Award, Box, CalendarCheck, Flame, Grid2X2 } from 'lucide-react'
import { useVisuals } from '../../context/useVisuals'
import {
  calculateHabitScore,
  computeStreaks,
  formatShortDate,
  getActiveMinutes,
  shiftDateISO,
} from '../../data/productivityConstants'
import type { ProductivityLogsMap } from '../../types/productivity'
import { SceneBoundary } from '../three/SceneBoundary'

const LazyHabitVoxelMatrix3D = lazy(
  () => import('../three/HabitVoxelMatrix3D'),
)

interface StreakAndHeatmapProps {
  logs: ProductivityLogsMap
  todayISO: string
  selectedDate: string
  onSelectDate: (date: string) => void
}

const HEATMAP_LEVEL_CLASSES = [
  'bg-slate-800 border-slate-700', // 0 habits
  'bg-emerald-950 border-emerald-800', // 1 habit
  'bg-emerald-800 border-emerald-700', // 2 habits
  'bg-emerald-600 border-emerald-500', // 3 habits
  'bg-emerald-500 border-emerald-400', // 4 habits
  'bg-emerald-300 border-emerald-200', // 5 habits
]

export function StreakAndHeatmap({
  logs,
  todayISO,
  selectedDate,
  onSelectDate,
}: StreakAndHeatmapProps) {
  const { use3D } = useVisuals()
  const [prefer3D, setPrefer3D] = useState(true)
  const show3D = use3D && prefer3D

  const { currentStreak, bestStreak } = computeStreaks(logs, todayISO)
  const selectedScore = calculateHabitScore(logs[selectedDate])

  // Last 30 days (oldest -> newest)
  const days = Array.from({ length: 30 }, (_, idx) => {
    const date = shiftDateISO(todayISO, -(29 - idx))
    const log = logs[date]
    const score = calculateHabitScore(log)
    const activeMin = getActiveMinutes(log)
    return { date, log, score, activeMin }
  })

  return (
    <section
      aria-label="Streaks and 30-day consistency heatmap"
      className="space-y-5 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30 sm:p-6"
    >
      {/* Streak Counter Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3.5 rounded-xl border border-emerald-400/45 bg-emerald-500/15 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-300">
            <Flame className="h-6 w-6" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
              Current Streak
            </p>
            <p className="text-2xl font-bold text-white tabular-nums">
              {currentStreak}{' '}
              <span className="text-sm font-semibold text-emerald-200">
                day{currentStreak === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/20 text-cyan-200">
            <Award className="h-6 w-6" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-200">
              Best Streak
            </p>
            <p className="text-2xl font-bold text-white tabular-nums">
              {bestStreak}{' '}
              <span className="text-sm font-semibold text-cyan-200">
                day{bestStreak === 1 ? '' : 's'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3.5 rounded-xl border border-slate-600 bg-slate-950 p-4">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-800 text-emerald-300">
            <CalendarCheck className="h-6 w-6" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
              {formatShortDate(selectedDate)} Score
            </p>
            <p className="text-2xl font-bold text-white tabular-nums">
              {selectedScore}{' '}
              <span className="text-sm font-semibold text-slate-300">
                / 5 habits
              </span>
            </p>
          </div>
        </div>
      </div>

      {/* 30-Day Consistency Heatmap */}
      <div className="space-y-3 border-t border-slate-800 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white">
              30-Day Consistency Heatmap
            </h2>
            <p className="text-xs text-slate-300">
              Hover any day for details · Click a square to edit that day&rsquo;s
              log · Streak counts 3+ habits/day.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {use3D && (
              <div className="inline-flex rounded-md border border-[#263042] bg-[#0d1118] p-0.5">
                <button
                  type="button"
                  onClick={() => setPrefer3D(false)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
                    !prefer3D
                      ? 'bg-[#1a2230] text-slate-100'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Grid2X2 className="h-3 w-3" />
                  2D
                </button>
                <button
                  type="button"
                  onClick={() => setPrefer3D(true)}
                  className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-medium ${
                    prefer3D
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Box className="h-3 w-3" />
                  3D
                </button>
              </div>
            )}

            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300">
              <span>Less</span>
              {HEATMAP_LEVEL_CLASSES.map((cls, idx) => (
                <span
                  key={idx}
                  className={`h-3.5 w-3.5 rounded-sm border ${cls}`}
                />
              ))}
              <span>More</span>
            </div>
          </div>
        </div>

        {(() => {
          const grid2D = (
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-10 lg:grid-cols-15">
              {days.map((day) => {
                const isSelected = day.date === selectedDate
                const isToday = day.date === todayISO
                const colorClass =
                  HEATMAP_LEVEL_CLASSES[Math.min(5, Math.max(0, day.score))]
                const tooltip = `${formatShortDate(day.date)} (${day.date}): ${day.score}/5 habits • ${day.activeMin} active min • Focus ${day.log?.focusScore ?? '—'}/5`

                return (
                  <button
                    key={day.date}
                    type="button"
                    title={tooltip}
                    aria-label={tooltip}
                    onClick={() => onSelectDate(day.date)}
                    className={`group relative flex h-11 flex-col items-center justify-center rounded-lg border transition-transform hover:scale-105 focus:outline-none ${colorClass} ${
                      isSelected
                        ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-[#11161f]'
                        : isToday
                          ? 'ring-1 ring-white/70'
                          : ''
                    }`}
                  >
                    <span
                      className={`text-[10px] font-bold tabular-nums ${
                        day.score >= 4 ? 'text-slate-950' : 'text-slate-100'
                      }`}
                    >
                      {day.date.slice(8)}
                    </span>
                    <span
                      className={`text-[9px] font-semibold leading-none ${
                        day.score >= 4 ? 'text-slate-900' : 'text-slate-200'
                      }`}
                    >
                      {day.score}/5
                    </span>

                    <span className="pointer-events-none absolute -top-11 left-1/2 z-20 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-white shadow-xl group-hover:block">
                      {formatShortDate(day.date)}: {day.score}/5 · {day.activeMin}m ·
                      Focus {day.log?.focusScore ?? '—'}
                    </span>
                  </button>
                )
              })}
            </div>
          )

          return show3D ? (
            <SceneBoundary fallback={grid2D}>
              <LazyHabitVoxelMatrix3D
                logs={logs}
                todayISO={todayISO}
                selectedDate={selectedDate}
                onSelectDate={onSelectDate}
              />
            </SceneBoundary>
          ) : (
            grid2D
          )
        })()}
      </div>
    </section>
  )
}
