import { lazy, useEffect, useMemo, useState } from 'react'
import {
  CalendarDays,
  CheckCircle2,
  Circle,
  Droplets,
  Footprints,
  GraduationCap,
  Loader2,
  Minus,
  Moon,
  Plus,
  Snowflake,
  Sparkles,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react'
import {
  FOCUS_LABELS,
  WATER_GOAL_ML,
  calculateHabitScore,
  computeStreaks,
  formatShortDate,
  getActiveMinutes,
  getTodayISO,
  shiftDateISO,
} from '../../data/productivityConstants'
import { callGeminiText, isAiProxyAvailable } from '../../services/aiProxy'
import { productivityStorage } from '../../services/productivityStorage'
import {
  workspaceMetaStorage,
  type WorkspaceMetaState,
} from '../../services/workspaceMetaStorage'
import type {
  DailyHabitLog,
  ProductivityLogsMap,
} from '../../types/productivity'
import { useVisuals } from '../../context/useVisuals'
import { SceneBoundary } from '../three/SceneBoundary'
import { KpiStrip } from '../ui/KpiStrip'
import { WorkspacePageHeader } from '../ui/WorkspacePageHeader'
import { SevenDayTrendChart } from './SevenDayTrendChart'
import { StreakAndHeatmap } from './StreakAndHeatmap'

const LazyWaterCylinder3D = lazy(() => import('../three/WaterCylinder3D'))

type ProductivityTab = 'daily' | 'insights'

export function SelfProductivityView() {
  const { use3D } = useVisuals()
  const todayISO = getTodayISO()
  const [activeTab, setActiveTab] = useState<ProductivityTab>('daily')
  const [selectedDate, setSelectedDate] = useState<string>(todayISO)
  const [logs, setLogs] = useState<ProductivityLogsMap>(() =>
    productivityStorage.loadLogs(),
  )
  const [meta, setMeta] = useState<WorkspaceMetaState>(() =>
    workspaceMetaStorage.load(),
  )
  const [weeklyReview, setWeeklyReview] = useState<string[] | null>(null)
  const [reviewLoading, setReviewLoading] = useState(false)

  useEffect(() => {
    productivityStorage.saveLogs(logs)
  }, [logs])

  useEffect(() => {
    workspaceMetaStorage.save(meta)
  }, [meta])

  const activeLog = productivityStorage.getLogForDate(logs, selectedDate)
  const isRestDay = Boolean(meta.restDayByDate[selectedDate])
  const extraHabits = meta.extraHabitsByDate[selectedDate] ?? {}
  const reflection = meta.reflectionByDate[selectedDate] ?? ''

  // Compute streaks while honoring Rest Day streak freezes
  const streaks = useMemo(() => {
    const base = computeStreaks(logs, todayISO)
    let frozenDays = 0
    for (let i = 0; i < 7; i++) {
      const d = shiftDateISO(todayISO, -i)
      if (meta.restDayByDate[d] && calculateHabitScore(logs[d]) < 3) {
        frozenDays += 1
      }
    }
    return {
      currentStreak: base.currentStreak + (isRestDay && calculateHabitScore(logs[todayISO]) < 3 ? 1 : 0),
      bestStreak: Math.max(base.bestStreak, base.currentStreak + (frozenDays > 0 ? 1 : 0)),
    }
  }, [logs, todayISO, meta.restDayByDate, isRestDay])

  // 4-habit tap-first score for today (%)
  const habitChecks = [
    activeLog.jogging.completed,
    Boolean(extraHabits.deepWork),
    activeLog.badminton.completed,
    Boolean(extraHabits.tutorStep),
  ]
  const checkedCount = habitChecks.filter(Boolean).length
  const habitScorePct = Math.round((checkedCount / 4) * 100)

  const avgFocus7d = useMemo(() => {
    const vals = Array.from({ length: 7 }, (_, idx) => {
      const iso = shiftDateISO(todayISO, -(6 - idx))
      return logs[iso]?.focusScore ?? 0
    }).filter((v) => v > 0)
    if (vals.length === 0) return '0.0'
    return (vals.reduce((s, v) => s + v, 0) / vals.length).toFixed(1)
  }, [logs, todayISO])

  const updateLog = (updated: DailyHabitLog) => {
    setLogs((prev) => ({ ...prev, [updated.date]: updated }))
  }

  const toggleRestDay = () => {
    setMeta((prev) => ({
      ...prev,
      restDayByDate: { ...prev.restDayByDate, [selectedDate]: !isRestDay },
    }))
  }

  const toggleExtraHabit = (key: 'deepWork' | 'tutorStep') => {
    setMeta((prev) => ({
      ...prev,
      extraHabitsByDate: {
        ...prev.extraHabitsByDate,
        [selectedDate]: {
          ...prev.extraHabitsByDate[selectedDate],
          [key]: !prev.extraHabitsByDate[selectedDate]?.[key],
        },
      },
    }))
  }

  const handleGenerateWeeklyReview = async () => {
    setReviewLoading(true)
    const weekRows = Array.from({ length: 7 }, (_, idx) => {
      const iso = shiftDateISO(todayISO, -(6 - idx))
      const l = logs[iso]
      return {
        date: formatShortDate(iso),
        activeMin: getActiveMinutes(l),
        waterMl: l?.waterMl ?? 0,
        sleep: l?.sleepHours ?? 0,
        focus: l?.focusScore ?? 0,
        restDay: Boolean(meta.restDayByDate[iso]),
        focusMin: meta.focusMinutesByDate[iso] ?? 0,
      }
    })

    try {
      if (isAiProxyAvailable()) {
        const prompt = `Summarize this student's last 7 days of habits in EXACTLY 3 concise, practical bullet points (max 20 words each, no intro text, start each line with "• ").
Data: ${JSON.stringify(weekRows)}`
        const text = await callGeminiText(prompt, {
          temperature: 0.35,
          systemInstruction:
            'You are a calm, encouraging personal performance coach. Give 3 concise, actionable bullets.',
        })
        const bullets = text
          .split(/\r?\n/)
          .map((line) => line.replace(/^[•\-*\d.)\s]+/, '').trim())
          .filter(Boolean)
          .slice(0, 3)
        if (bullets.length > 0) {
          setWeeklyReview(bullets)
          return
        }
      }
    } catch {
      // Fall back gracefully to local computed summary
    } finally {
      setReviewLoading(false)
    }

    const avgMin = Math.round(
      weekRows.reduce((s, r) => s + r.activeMin, 0) / weekRows.length,
    )
    const avgSleep = (
      weekRows.reduce((s, r) => s + r.sleep, 0) / weekRows.length
    ).toFixed(1)
    const lowWaterDays = weekRows.filter((r) => r.waterMl < WATER_GOAL_ML).length
    setWeeklyReview([
      `Averaged ${avgMin} active min/day and ${avgFocus7d}/5 focus score over the last 7 days.`,
      `Sleep averaged ${avgSleep} hrs/night — keep aiming for 7.5+ hrs before heavy study days.`,
      lowWaterDays > 0
        ? `Hit the 3.0 L water goal on ${7 - lowWaterDays}/7 days — keep a bottle beside your desk.`
        : 'Perfect 7/7 hydration consistency this week — keep it rolling!',
    ])
  }

  const waterPct = Math.min(
    100,
    Math.round((activeLog.waterMl / WATER_GOAL_ML) * 100),
  )
  const waterLiters = (activeLog.waterMl / 1000)
    .toFixed(2)
    .replace(/\.00$/, '.0')

  const habitCards = [
    {
      id: 'jog',
      title: 'Morning Jogging',
      sub:
        activeLog.jogging.completed && activeLog.jogging.durationMin > 0
          ? `${activeLog.jogging.durationMin}m · ${activeLog.jogging.distanceKm} km`
          : 'Auto-syncs with Day Planner jog slot',
      done: activeLog.jogging.completed,
      icon: Footprints,
      onToggle: () =>
        updateLog({
          ...activeLog,
          jogging: {
            ...activeLog.jogging,
            completed: !activeLog.jogging.completed,
            durationMin:
              !activeLog.jogging.completed && activeLog.jogging.durationMin === 0
                ? 40
                : activeLog.jogging.durationMin,
            distanceKm:
              !activeLog.jogging.completed && activeLog.jogging.distanceKm === 0
                ? 5
                : activeLog.jogging.distanceKm,
          },
        }),
    },
    {
      id: 'deep-work',
      title: 'Deep Work Focus',
      sub:
        (meta.focusMinutesByDate[selectedDate] ?? 0) > 0
          ? `${meta.focusMinutesByDate[selectedDate]}m logged via Pomodoro`
          : 'Auto-syncs with Day Planner focus timer',
      done: Boolean(extraHabits.deepWork),
      icon: Timer,
      onToggle: () => toggleExtraHabit('deepWork'),
    },
    {
      id: 'sports',
      title: 'Evening Sports',
      sub:
        activeLog.badminton.completed && activeLog.badminton.durationMin > 0
          ? `${activeLog.badminton.durationMin}m · ${activeLog.badminton.intensity}`
          : 'Badminton / outdoor movement',
      done: activeLog.badminton.completed,
      icon: Trophy,
      onToggle: () =>
        updateLog({
          ...activeLog,
          badminton: {
            ...activeLog.badminton,
            completed: !activeLog.badminton.completed,
            durationMin:
              !activeLog.badminton.completed &&
              activeLog.badminton.durationMin === 0
                ? 60
                : activeLog.badminton.durationMin,
          },
        }),
    },
    {
      id: 'tutor-step',
      title: 'Academic Tutor Step',
      sub: 'Auto-syncs when you master a step in Tutor',
      done: Boolean(extraHabits.tutorStep),
      icon: GraduationCap,
      onToggle: () => toggleExtraHabit('tutorStep'),
    },
  ]

  return (
    <div className="space-y-6">
      <WorkspacePageHeader<ProductivityTab>
        pageName="Productivity"
        title="Productivity"
        subtitle="Simple daily check-in, vitals, consistency heatmap, and weekly insights."
        tabs={[
          { id: 'daily', label: 'Daily Log' },
          { id: 'insights', label: 'Streaks & Insights' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        actions={
          <>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-2 text-xs text-slate-200">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                aria-label="Select log date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
              />
            </label>

            <button
              type="button"
              onClick={toggleRestDay}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                isRestDay
                  ? 'border-sky-400/50 bg-sky-500/15 text-sky-200'
                  : 'border-[#263042] bg-[#11161f] text-slate-300 hover:border-[#36445c]'
              }`}
            >
              <Snowflake className="h-3.5 w-3.5" />
              {isRestDay ? 'Rest Day Active' : 'Rest Day'}
            </button>
          </>
        }
      />

      {/* Strict 3-Card Top KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'prod-score',
            label: 'Habit Score Today',
            value: isRestDay ? 'Frozen' : `${habitScorePct}%`,
            meta: isRestDay
              ? 'Rest day protects your streak'
              : `${checkedCount} of 4 daily habits completed`,
            valueClassName: isRestDay ? 'text-sky-300' : 'text-emerald-400',
          },
          {
            id: 'prod-streak',
            label: 'Active Streak',
            value: `${streaks.currentStreak} day${streaks.currentStreak === 1 ? '' : 's'}`,
            meta: `Best streak: ${streaks.bestStreak} days`,
          },
          {
            id: 'prod-focus',
            label: 'Avg Focus (7d)',
            value: `${avgFocus7d} / 5`,
            meta: `Today: ${activeLog.focusScore}/5 · ${FOCUS_LABELS[activeLog.focusScore]}`,
          },
        ]}
      />

      {activeTab === 'daily' ? (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Left: Tap-First Daily Habit Check-In */}
          <section className="space-y-3 rounded-xl border border-[#1e2634] bg-[#11161f] p-6">
            <h2 className="text-sm font-semibold text-slate-100">
              Daily Habit Check-In
            </h2>
            <div className="space-y-2.5">
              {habitCards.map((habit) => {
                const Icon = habit.icon
                return (
                  <button
                    key={habit.id}
                    type="button"
                    onClick={habit.onToggle}
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-4 py-3.5 text-left transition-colors ${
                      habit.done
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-[#1e2634] bg-[#0d1118] hover:border-[#2c384b]'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${
                          habit.done
                            ? 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
                            : 'border-[#263042] bg-[#11161f] text-slate-400'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`truncate text-sm font-medium ${
                            habit.done ? 'text-slate-100' : 'text-slate-200'
                          }`}
                        >
                          {habit.title}
                        </p>
                        <p className="truncate text-xs text-slate-400">
                          {habit.sub}
                        </p>
                      </div>
                    </div>

                    {habit.done ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-600" />
                    )}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Right: Vitals & Focus */}
          <section className="space-y-5 rounded-xl border border-[#1e2634] bg-[#11161f] p-6">
            <h2 className="text-sm font-semibold text-slate-100">
              Vitals &amp; Focus
            </h2>

            {/* Water Intake (+250 ml & +500 ml pill buttons + 3D Liquid Cylinder) */}
            <div className="flex items-center gap-4 rounded-lg border border-[#1e2634] bg-[#0d1118] p-4">
              {use3D && (
                <SceneBoundary fallback={null}>
                  <LazyWaterCylinder3D
                    waterMl={activeLog.waterMl}
                    goalMl={WATER_GOAL_ML}
                  />
                </SceneBoundary>
              )}

              <div className="flex-1 space-y-2.5 min-w-0">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                    <Droplets className="h-4 w-4 text-emerald-400" />
                    Water Intake
                  </span>
                  <span className="font-semibold tabular-nums text-slate-100">
                    {waterLiters} / 3.0 L ({waterPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#1a2230]">
                  <div
                    className="h-full rounded-full bg-emerald-400 transition-all"
                    style={{ width: `${waterPct}%` }}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={activeLog.waterMl === 0}
                    onClick={() =>
                      updateLog({
                        ...activeLog,
                        waterMl: Math.max(0, activeLog.waterMl - 250),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#263042] bg-[#11161f] px-3 py-1 text-xs font-medium text-slate-300 hover:text-white disabled:opacity-40"
                  >
                    <Minus className="h-3 w-3" />
                    250 ml
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLog({
                        ...activeLog,
                        waterMl: Math.min(6000, activeLog.waterMl + 250),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 hover:bg-emerald-500/25"
                  >
                    <Plus className="h-3 w-3" />
                    250 ml
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateLog({
                        ...activeLog,
                        waterMl: Math.min(6000, activeLog.waterMl + 500),
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                  >
                    <Plus className="h-3 w-3" />
                    500 ml
                  </button>
                </div>
              </div>
            </div>

            {/* Sleep Hours Slider */}
            <div className="space-y-2 rounded-lg border border-[#1e2634] bg-[#0d1118] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <Moon className="h-4 w-4 text-slate-400" />
                  Sleep Hours
                </span>
                <span className="font-semibold tabular-nums text-slate-100">
                  {activeLog.sleepHours.toFixed(1)} hrs
                </span>
              </div>
              <input
                type="range"
                min="4"
                max="10"
                step="0.5"
                value={activeLog.sleepHours}
                aria-label="Sleep hours"
                onChange={(e) =>
                  updateLog({
                    ...activeLog,
                    sleepHours: Number(e.target.value),
                  })
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#1a2230] accent-emerald-400"
              />
            </div>

            {/* 1-5 Focus Score Pill Selector */}
            <div className="space-y-2 rounded-lg border border-[#1e2634] bg-[#0d1118] p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-300">
                  <Zap className="h-4 w-4 text-emerald-400" />
                  Focus Score
                </span>
                <span className="font-medium text-emerald-300">
                  {activeLog.focusScore}/5 · {FOCUS_LABELS[activeLog.focusScore]}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-2">
                {[1, 2, 3, 4, 5].map((score) => {
                  const selected = activeLog.focusScore === score
                  return (
                    <button
                      key={score}
                      type="button"
                      onClick={() => updateLog({ ...activeLog, focusScore: score })}
                      className={`rounded-full border py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                          : 'border-[#263042] bg-[#11161f] text-slate-300 hover:border-[#36445c]'
                      }`}
                    >
                      {score}
                    </button>
                  )
                })}
              </div>
            </div>

            {/* 1-line Nightly Reflection */}
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-300">
                Nightly Reflection
              </span>
              <input
                type="text"
                value={reflection}
                onChange={(e) =>
                  setMeta((prev) => ({
                    ...prev,
                    reflectionByDate: {
                      ...prev.reflectionByDate,
                      [selectedDate]: e.target.value,
                    },
                  }))
                }
                placeholder="One line on what went well today..."
                className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
              />
            </label>
          </section>
        </div>
      ) : (
        /* Sub-Tab 2: Streaks & Insights */
        <div className="space-y-6">
          {/* On-Demand Weekly AI Review Card (no full chat drawer) */}
          <section className="space-y-3 rounded-xl border border-[#1e2634] bg-[#11161f] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">
                  Weekly AI Review
                </h2>
                <p className="text-xs text-slate-400">
                  Concise 3-bullet summary of your last 7 days of activity, sleep, and focus.
                </p>
              </div>
              <button
                type="button"
                disabled={reviewLoading}
                onClick={() => void handleGenerateWeeklyReview()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
              >
                {reviewLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Generate Weekly AI Review
              </button>
            </div>

            {weeklyReview && (
              <ul className="space-y-2 border-t border-[#1e2634] pt-3">
                {weeklyReview.map((bullet, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-2.5 rounded-lg border border-[#1e2634] bg-[#0d1118] px-3.5 py-2.5 text-sm text-slate-200"
                  >
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <StreakAndHeatmap
            logs={logs}
            todayISO={todayISO}
            selectedDate={selectedDate}
            onSelectDate={(d) => {
              setSelectedDate(d)
              setActiveTab('daily')
            }}
          />

          <SevenDayTrendChart logs={logs} todayISO={todayISO} />
        </div>
      )}
    </div>
  )
}
