import {
  CheckCircle2,
  Droplets,
  Footprints,
  Minus,
  Moon,
  Plus,
  Trophy,
  Zap,
} from 'lucide-react'
import {
  FOCUS_LABELS,
  SPORT_INTENSITIES,
  WATER_GOAL_ML,
} from '../../data/productivityConstants'
import type { DailyHabitLog, SportIntensity } from '../../types/productivity'

interface DailyLoggersProps {
  log: DailyHabitLog
  onChange: (updated: DailyHabitLog) => void
}

export function DailyLoggers({ log, onChange }: DailyLoggersProps) {
  const waterPct = Math.min(100, Math.round((log.waterMl / WATER_GOAL_ML) * 100))
  const waterLiters = (log.waterMl / 1000).toFixed(2).replace(/\.00$/, '.0')

  const sleepQuality =
    log.sleepHours >= 7.5
      ? { label: 'Restorative', className: 'text-emerald-300 border-emerald-400/40 bg-emerald-500/15' }
      : log.sleepHours >= 6.5
        ? { label: 'Decent', className: 'text-cyan-200 border-cyan-400/40 bg-cyan-500/15' }
        : { label: 'Short Sleep', className: 'text-amber-200 border-amber-400/40 bg-amber-500/15' }

  return (
    <section aria-label="Daily habit quick loggers" className="grid gap-4 md:grid-cols-2">
      {/* 1. Morning Jogging */}
      <article
        className={`space-y-4 rounded-2xl border p-5 shadow-xl shadow-black/25 transition-colors ${
          log.jogging.completed
            ? 'border-emerald-400/50 bg-slate-900'
            : 'border-slate-700/80 bg-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
              <Footprints className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white">Morning Jogging</h3>
              <p className="text-xs text-slate-300">5:45 AM – 7:30 AM slot</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...log,
                jogging: {
                  ...log.jogging,
                  completed: !log.jogging.completed,
                  durationMin:
                    !log.jogging.completed && log.jogging.durationMin === 0
                      ? 40
                      : log.jogging.durationMin,
                  distanceKm:
                    !log.jogging.completed && log.jogging.distanceKm === 0
                      ? 5
                      : log.jogging.distanceKm,
                },
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
              log.jogging.completed
                ? 'border-emerald-400 bg-emerald-400 text-slate-950'
                : 'border-slate-600 bg-slate-950 text-slate-100 hover:border-emerald-400/60'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {log.jogging.completed ? 'Done' : 'Mark Done'}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-200">
              Duration (min)
            </span>
            <input
              type="number"
              min="0"
              max="300"
              value={log.jogging.durationMin}
              onChange={(e) =>
                onChange({
                  ...log,
                  jogging: {
                    ...log.jogging,
                    durationMin: Math.max(0, Number(e.target.value) || 0),
                  },
                })
              }
              className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm font-semibold text-white tabular-nums focus:border-emerald-400 focus:outline-none"
            />
          </label>

          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-200">
              Distance (km)
            </span>
            <input
              type="number"
              min="0"
              max="50"
              step="0.1"
              value={log.jogging.distanceKm}
              onChange={(e) =>
                onChange({
                  ...log,
                  jogging: {
                    ...log.jogging,
                    distanceKm: Math.max(0, Number(e.target.value) || 0),
                  },
                })
              }
              className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm font-semibold text-white tabular-nums focus:border-emerald-400 focus:outline-none"
            />
          </label>
        </div>
      </article>

      {/* 2. Badminton / Sports */}
      <article
        className={`space-y-4 rounded-2xl border p-5 shadow-xl shadow-black/25 transition-colors ${
          log.badminton.completed
            ? 'border-cyan-400/50 bg-slate-900'
            : 'border-slate-700/80 bg-slate-900'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
              <Trophy className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white">
                Badminton / Sports
              </h3>
              <p className="text-xs text-slate-300">6:00 PM – 7:30 PM slot</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onChange({
                ...log,
                badminton: {
                  ...log.badminton,
                  completed: !log.badminton.completed,
                  durationMin:
                    !log.badminton.completed && log.badminton.durationMin === 0
                      ? 60
                      : log.badminton.durationMin,
                },
              })
            }
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition-colors ${
              log.badminton.completed
                ? 'border-cyan-400 bg-cyan-400 text-slate-950'
                : 'border-slate-600 bg-slate-950 text-slate-100 hover:border-cyan-400/60'
            }`}
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            {log.badminton.completed ? 'Done' : 'Mark Done'}
          </button>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1">
            <span className="text-xs font-semibold text-slate-200">
              Duration (min)
            </span>
            <input
              type="number"
              min="0"
              max="300"
              value={log.badminton.durationMin}
              onChange={(e) =>
                onChange({
                  ...log,
                  badminton: {
                    ...log.badminton,
                    durationMin: Math.max(0, Number(e.target.value) || 0),
                  },
                })
              }
              className="w-full rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-sm font-semibold text-white tabular-nums focus:border-cyan-400 focus:outline-none"
            />
          </label>

          <div className="space-y-1">
            <span className="block text-xs font-semibold text-slate-200">
              Intensity
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-xl border border-slate-700 bg-slate-950 p-1">
              {SPORT_INTENSITIES.map((level: SportIntensity) => {
                const active = log.badminton.intensity === level
                return (
                  <button
                    key={level}
                    type="button"
                    onClick={() =>
                      onChange({
                        ...log,
                        badminton: { ...log.badminton, intensity: level },
                      })
                    }
                    className={`rounded-lg px-1.5 py-1.5 text-[11px] font-bold transition-colors ${
                      active
                        ? 'bg-cyan-400 text-slate-950'
                        : 'text-slate-200 hover:text-white'
                    }`}
                  >
                    {level}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </article>

      {/* 3. Water Intake Tracker (3.0 L goal) */}
      <article className="space-y-4 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/25">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
              <Droplets className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-white">Water Intake</h3>
              <p className="text-xs text-slate-300">Daily goal: 3.0 L (3,000 ml)</p>
            </div>
          </div>
          <span className="text-lg font-bold tabular-nums text-cyan-300">
            {waterLiters} L
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate-200 tabular-nums">
              {log.waterMl.toLocaleString('en-IN')} / 3,000 ml
            </span>
            <span
              className={
                waterPct >= 100 ? 'text-emerald-300' : 'text-cyan-200'
              }
            >
              {waterPct}%
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-950 ring-1 ring-inset ring-slate-700">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                waterPct >= 100
                  ? 'bg-emerald-400'
                  : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
              }`}
              style={{ width: `${waterPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={log.waterMl === 0}
            onClick={() =>
              onChange({ ...log, waterMl: Math.max(0, log.waterMl - 250) })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-600 bg-slate-950 py-2 text-xs font-bold text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800 disabled:opacity-45"
          >
            <Minus className="h-3.5 w-3.5" />
            250 ml
          </button>
          <button
            type="button"
            onClick={() =>
              onChange({ ...log, waterMl: Math.min(6000, log.waterMl + 250) })
            }
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-400 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-cyan-300"
          >
            <Plus className="h-3.5 w-3.5" />
            250 ml
          </button>
        </div>
      </article>

      {/* 4. Sleep Hours Slider + 5. Focus & Energy Score */}
      <article className="space-y-5 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/25">
        {/* Sleep Slider */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-violet-400/40 bg-violet-500/15 text-violet-200">
                <Moon className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Sleep Hours</h3>
                <p className="text-[11px] text-slate-300">Goal: 7.0+ hrs</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${sleepQuality.className}`}
              >
                {sleepQuality.label}
              </span>
              <span className="text-base font-bold tabular-nums text-white">
                {log.sleepHours.toFixed(1)}h
              </span>
            </div>
          </div>

          <input
            type="range"
            min="4"
            max="10"
            step="0.5"
            value={log.sleepHours}
            aria-label="Sleep hours"
            onChange={(e) =>
              onChange({ ...log, sleepHours: Number(e.target.value) })
            }
            className="h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-950 accent-emerald-400 ring-1 ring-inset ring-slate-700"
          />
          <div className="flex justify-between text-[11px] font-medium text-slate-400">
            <span>4h</span>
            <span>6h</span>
            <span>7h</span>
            <span>8h</span>
            <span>10h</span>
          </div>
        </div>

        {/* Daily Focus & Energy Score (1-5) */}
        <div className="space-y-2.5 border-t border-slate-800 pt-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">
                Focus &amp; Energy Score
              </h3>
            </div>
            <span className="text-xs font-bold text-emerald-300">
              {log.focusScore}/5 · {FOCUS_LABELS[log.focusScore]}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-2">
            {[1, 2, 3, 4, 5].map((score) => {
              const selected = log.focusScore === score
              return (
                <button
                  key={score}
                  type="button"
                  onClick={() => onChange({ ...log, focusScore: score })}
                  className={`flex flex-col items-center rounded-xl border py-2 text-xs font-bold transition-all ${
                    selected
                      ? 'border-emerald-400 bg-emerald-400 text-slate-950 shadow-md shadow-emerald-500/20'
                      : 'border-slate-700 bg-slate-950 text-slate-100 hover:border-emerald-400/60 hover:bg-slate-800'
                  }`}
                >
                  <span className="text-sm">{score}</span>
                </button>
              )
            })}
          </div>
        </div>
      </article>
    </section>
  )
}
