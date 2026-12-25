import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Circle,
  FileUp,
  Flame,
  GraduationCap,
  Plus,
  Sparkles,
  Timer,
  Wallet,
} from 'lucide-react'
import {
  formatINR,
  getCurrentMonthISO,
  getTodayISO,
} from '../../data/moneyConstants'
import {
  CATEGORY_BADGE_CLASSES as PLANNER_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
} from '../../data/plannerConstants'
import { computeStreaks } from '../../data/productivityConstants'
import { SUBJECT_BADGE_CLASSES } from '../../data/tutorConstants'
import { useVisuals } from '../../context/useVisuals'
import { moneyStorage } from '../../services/moneyStorage'
import { plannerStorage } from '../../services/plannerStorage'
import { productivityStorage } from '../../services/productivityStorage'
import { Clapperboard } from 'lucide-react'
import { studioStorage } from '../../services/studioStorage'
import type { StudioSubTab } from '../../types/studio'
import { tutorStorage } from '../../services/tutorStorage'
import { workspaceMetaStorage } from '../../services/workspaceMetaStorage'
import type { ViewId } from '../../types/navigation'
import type { PlannerState } from '../../types/planner'
import {
  computeMoneyStats,
  computeSpendingBreakdown,
  toPaise,
} from '../../utils/moneyCalculations'
import type { CoreOrbMood } from '../three/LifeCoreOrb3D'
import { SceneBoundary } from '../three/SceneBoundary'
import type { MoneyCommandType } from '../ui/CommandPalette'

const LazyLifeCoreOrb3D = lazy(() => import('../three/LifeCoreOrb3D'))

interface OverviewViewProps {
  onNavigate: (view: ViewId) => void
  onMoneyCommand?: (type: MoneyCommandType, month?: string) => void
  onStudioAction?: (subTab: StudioSubTab, opts?: { openRecorder?: boolean; createNewNote?: boolean }) => void
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatFullDate(): string {
  return new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function getDayProgressPercent(): number {
  const now = new Date()
  const mins = now.getHours() * 60 + now.getMinutes()
  // Track waking day 5:30 AM -> 10:30 PM (1020 mins)
  const pct = ((mins - 330) / 1020) * 100
  return Math.max(0, Math.min(100, Math.round(pct)))
}

function MiniSparkline({ points }: { points: number[] }) {
  const max = Math.max(...points, 1)
  const w = 96
  const h = 28
  const coords = points
    .map((v, i) => {
      const x = (i / Math.max(1, points.length - 1)) * w
      const y = h - (v / max) * (h - 6) - 3
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id="spark-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--accent-from)" />
          <stop offset="100%" stopColor="var(--accent-to)" />
        </linearGradient>
      </defs>
      <polyline
        fill="none"
        stroke="url(#spark-grad)"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={coords}
      />
    </svg>
  )
}

function RadialProgressRing({ percent }: { percent: number }) {
  const r = 18
  const c = 2 * Math.PI * r
  const offset = c - (Math.max(0, Math.min(100, percent)) / 100) * c
  return (
    <svg width="46" height="46" viewBox="0 0 46 46" aria-hidden="true" className="shrink-0 -rotate-90">
      <circle cx="23" cy="23" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="4" />
      <circle
        cx="23"
        cy="23"
        r={r}
        fill="none"
        stroke={percent >= 100 ? 'var(--positive)' : 'var(--accent-from)'}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        style={{ transition: 'stroke-dashoffset 0.5s ease' }}
      />
    </svg>
  )
}

export function OverviewView({
  onNavigate,
  onMoneyCommand,
  onStudioAction,
}: OverviewViewProps) {
  const { use3D, motionMode } = useVisuals()
  const [todayISO] = useState(() => getTodayISO())
  const [currentMonth] = useState(() => getCurrentMonthISO())
  const [dayProgress] = useState(() => getDayProgressPercent())

  const [transactions] = useState(() => moneyStorage.loadTransactions())
  const [budgets] = useState(() => moneyStorage.loadCategoryBudgets())
  const [courses] = useState(() => tutorStorage.loadCourses())
  const [activeCourseId] = useState(() => tutorStorage.loadActiveCourseId(courses))
  const [plannerState, setPlannerState] = useState<PlannerState>(() =>
    plannerStorage.loadState(),
  )
  const [habitLogs] = useState(() => productivityStorage.loadLogs())
  const [meta] = useState(() => workspaceMetaStorage.load())
  const [studioVlogs] = useState(() => studioStorage.loadVlogs())
  const [studioVocab] = useState(() => studioStorage.loadVocab())
  const [studioSessions] = useState(() => studioStorage.loadSessions())
  const hasTodayVlog = studioVlogs.some((v) => v.recordedDate === todayISO)
  const dueVocabCount = studioVocab.filter(
    (v) => !v.mastered && v.nextReviewDate <= todayISO,
  ).length

  useEffect(() => {
    plannerStorage.saveState(plannerState)
  }, [plannerState])

  // Single-source-of-truth Money metrics & 7-day sparkline
  const finance = useMemo(() => {
    const stats = computeMoneyStats(transactions, budgets, currentMonth)
    const breakdown = computeSpendingBreakdown(
      transactions.filter((t) => t.date.startsWith(currentMonth)),
      true,
    )
    const buckets: number[] = []
    const base = new Date(`${todayISO}T00:00:00`)
    for (let i = 6; i >= 0; i--) {
      const d = new Date(base)
      d.setDate(d.getDate() - i)
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      const sumPaise = transactions
        .filter((t) => t.date === iso && t.type === 'expense')
        .reduce((s, t) => s + toPaise(t.amount), 0)
      buckets.push(sumPaise / 100)
    }
    return {
      spentThisMonth: stats.spentThisMonth,
      netUdhaar: stats.netUdhaar,
      alerts: stats.budgetAlerts,
      pendingMiscCount: breakdown.pendingMiscCount,
      pendingMiscTotal: breakdown.pendingMiscTotal,
      sparkline: buckets,
    }
  }, [transactions, budgets, currentMonth, todayISO])

  // Day Planner Top 3 synced directly
  const todayTasks = useMemo(
    () => plannerState.tasks.filter((t) => t.date === todayISO),
    [plannerState.tasks, todayISO],
  )
  const top3Tasks = useMemo(
    () => todayTasks.filter((t) => t.isTop3).slice(0, 3),
    [todayTasks],
  )
  const top3Done = top3Tasks.filter((t) => t.completed).length
  const totalDone = todayTasks.filter((t) => t.completed).length
  const top3Pct = top3Tasks.length > 0 ? Math.round((top3Done / top3Tasks.length) * 100) : 0

  const toggleTop3 = (id: string) => {
    setPlannerState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t,
      ),
    }))
  }

  // Academic Tutor active course
  const activeCourse =
    courses.find((c) => c.id === activeCourseId) ?? courses[0]
  const courseDone =
    activeCourse?.steps.filter(
      (s) => s.status === 'mastered' || s.status === 'skipped',
    ).length ?? 0
  const courseTotal = activeCourse?.steps.length ?? 0
  const coursePct = courseTotal > 0 ? Math.round((courseDone / courseTotal) * 100) : 0
  const nextStep =
    activeCourse?.steps.find((s) => s.status === 'active') ??
    activeCourse?.steps.find((s) => s.status === 'locked') ??
    activeCourse?.steps[activeCourse.steps.length - 1]

  // Active Habit Streak
  const { currentStreak, bestStreak } = computeStreaks(habitLogs, todayISO)
  const focusToday = meta.focusMinutesByDate[todayISO] ?? 0

  // Core Orb mood from live system state
  const orbMood: CoreOrbMood =
    finance.alerts.length > 0
      ? 'alert'
      : top3Tasks.length > 0 && top3Done === top3Tasks.length
        ? 'complete'
        : 'calm'

  const runMoney = (type: MoneyCommandType) => {
    if (onMoneyCommand) onMoneyCommand(type)
    else onNavigate('money-manager')
  }

  const orbFallback = (
    <div
      aria-hidden="true"
      className="h-28 w-28 rounded-full sm:h-36 sm:w-36"
      style={{
        background:
          orbMood === 'alert'
            ? 'radial-gradient(circle at 35% 30%, #FEF08A, #F59E0B 48%, #FB7185 100%)'
            : orbMood === 'complete'
              ? 'radial-gradient(circle at 35% 30%, #6EE7B7, #10B981 50%, #22D3EE 100%)'
              : 'radial-gradient(circle at 35% 30%, #A5B4FC, #4F46E5 50%, #22D3EE 100%)',
        boxShadow: '0 0 42px -6px rgba(79, 70, 229, 0.5)',
      }}
    />
  )

  return (
    <div className="space-y-6">
      {/* 1. HERO PULSE BENTO CARD with Breathing 3D Core Orb */}
      <section className="glass-card relative overflow-hidden rounded-2xl p-5 sm:p-7">
        <div
          aria-hidden="true"
          className="brand-gradient-line absolute inset-x-0 top-0 h-[2px] opacity-80"
        />
        <div className="grid items-center gap-6 md:grid-cols-12">
          <div className="space-y-4 md:col-span-8">
            <div className="space-y-1">
              <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                {formatFullDate()} · Day Progress {dayProgress}%
              </p>
              <h1
                className="font-display text-3xl font-bold tracking-tight sm:text-4xl"
                style={{ color: 'var(--text-primary)' }}
              >
                {getGreeting()}
              </h1>
              <div className="mt-2 h-1.5 w-full max-w-xs overflow-hidden rounded-full" style={{ background: 'var(--card-muted)' }}>
                <div
                  className="brand-gradient-line h-full rounded-full transition-all duration-500"
                  style={{ width: `${dayProgress}%` }}
                />
              </div>
            </div>

            {/* Quick-action pills */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => runMoney('add-expense')}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Expense
              </button>
              <button
                type="button"
                onClick={() => runMoney('ask-copilot')}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                style={{
                  background: 'var(--card-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
                Ask AI
              </button>
              <button
                type="button"
                onClick={() => runMoney('upload-statement')}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                style={{
                  background: 'var(--card-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                <FileUp className="h-3.5 w-3.5" style={{ color: 'var(--accent-to)' }} />
                Upload Statement
              </button>
              <button
                type="button"
                onClick={() => onNavigate('day-planner')}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors"
                style={{
                  background: 'var(--card-muted)',
                  borderColor: 'var(--border)',
                  color: 'var(--text-primary)',
                }}
              >
                Plan Today
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 3D Breathing Core Orb */}
          <div className="flex flex-col items-center justify-center md:col-span-4">
            <div className="relative flex h-36 w-36 items-center justify-center sm:h-44 sm:w-44">
              {use3D ? (
                <SceneBoundary fallback={orbFallback}>
                  <Suspense fallback={orbFallback}>
                    <LazyLifeCoreOrb3D
                      mood={orbMood}
                      subtle={motionMode === 'subtle'}
                    />
                  </Suspense>
                </SceneBoundary>
              ) : (
                orbFallback
              )}
            </div>
            <span
              className="mt-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
              style={{
                background:
                  orbMood === 'alert'
                    ? 'var(--warning-soft)'
                    : orbMood === 'complete'
                      ? 'var(--positive-soft)'
                      : 'var(--accent-soft)',
                color:
                  orbMood === 'alert'
                    ? 'var(--warning)'
                    : orbMood === 'complete'
                      ? 'var(--positive)'
                      : 'var(--accent-from)',
              }}
            >
              {orbMood === 'alert'
                ? `${finance.alerts.length} budget alert${finance.alerts.length === 1 ? '' : 's'}`
                : orbMood === 'complete'
                  ? 'All Top 3 Complete'
                  : 'System Calm & Synced'}
            </span>
          </div>
        </div>
      </section>

      {/* 2. TIGHT BENTO KPI GRID (2-col mobile, 3-col desktop) */}
      <section className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('money-manager')}
          className="glass-card col-span-2 flex items-center justify-between gap-3 rounded-xl p-4 text-left transition-transform hover:-translate-y-0.5 sm:p-5 lg:col-span-1"
        >
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Spent ({currentMonth})
            </p>
            <p className="font-display text-2xl font-bold tracking-tight tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatINR(finance.spentThisMonth)}
            </p>
            <p className="text-[11px]" style={{ color: finance.alerts.length > 0 ? 'var(--warning)' : 'var(--text-muted)' }}>
              {finance.alerts.length > 0
                ? `${finance.alerts.length} budget alert${finance.alerts.length === 1 ? '' : 's'}`
                : 'Active budgets on track'}
            </p>
          </div>
          <MiniSparkline points={finance.sparkline} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('day-planner')}
          className="glass-card flex items-center justify-between gap-2 rounded-xl p-4 text-left transition-transform hover:-translate-y-0.5 sm:p-5"
        >
          <div className="min-w-0 space-y-1">
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Priorities Done
            </p>
            <p className="font-display text-2xl font-bold tracking-tight tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {top3Done}/{top3Tasks.length || 3}
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {totalDone} tasks · {focusToday}m focus
            </p>
          </div>
          <RadialProgressRing percent={top3Pct} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('self-productivity')}
          className="glass-card flex flex-col justify-between gap-2 rounded-xl p-4 text-left transition-transform hover:-translate-y-0.5 sm:p-5"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
              Habit Streak
            </p>
            <Flame className="h-4 w-4" style={{ color: 'var(--warning)' }} />
          </div>
          <p className="font-display text-2xl font-bold tracking-tight tabular-nums" style={{ color: 'var(--positive)' }}>
            {currentStreak}{' '}
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              days
            </span>
          </p>
          <div className="flex items-center gap-1.5">
            {Array.from({ length: 7 }).map((_, i) => (
              <span
                key={i}
                className="h-1.5 flex-1 rounded-full"
                style={{
                  background:
                    i >= 7 - Math.min(7, currentStreak)
                      ? 'var(--positive)'
                      : 'var(--border-strong)',
                }}
              />
            ))}
            <span className="ml-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
              Best {bestStreak}d
            </span>
          </div>
        </button>
      </section>

      {/* 3. BENTO LOWER GRID: Needs Your Attention + Active Course */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* Needs Your Attention / Top 3 Action Center */}
        <section className="glass-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-7">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
                Needs Your Attention
              </h2>
              <button
                type="button"
                onClick={() => onNavigate('day-planner')}
                className="inline-flex items-center gap-1 text-xs font-medium"
                style={{ color: 'var(--accent-from)' }}
              >
                Open Planner
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* 1-tap Attention Pills */}
            {(finance.pendingMiscCount > 0 || finance.alerts.length > 0 || finance.netUdhaar !== 0) && (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {finance.pendingMiscCount > 0 && (
                  <button
                    type="button"
                    onClick={() => runMoney('clarify-misc')}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors"
                    style={{
                      background: 'var(--warning-soft)',
                      borderColor: 'var(--warning)',
                    }}
                  >
                    <span className="font-semibold" style={{ color: 'var(--warning)' }}>
                      Clarify {finance.pendingMiscCount} Misc ({formatINR(finance.pendingMiscTotal)})
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--warning)' }} />
                  </button>
                )}

                {finance.alerts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('money-manager')}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors"
                    style={{
                      background: 'var(--danger-soft)',
                      borderColor: 'var(--danger)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--danger)' }}>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      {finance.alerts.length} Budget Alert{finance.alerts.length === 1 ? '' : 's'}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--danger)' }} />
                  </button>
                )}

                {finance.netUdhaar !== 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('money-manager')}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors"
                    style={{
                      background: 'var(--card-muted)',
                      borderColor: 'var(--border)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                      <Wallet className="h-3.5 w-3.5" />
                      Net Udhaar
                    </span>
                    <span
                      className="font-semibold tabular-nums"
                      style={{ color: finance.netUdhaar < 0 ? 'var(--danger)' : 'var(--positive)' }}
                    >
                      {finance.netUdhaar > 0 ? '+' : '−'}
                      {formatINR(finance.netUdhaar)}
                    </span>
                  </button>
                )}

                {/* Compact Studio Pulse */}
                <button
                  type="button"
                  onClick={() =>
                    onStudioAction
                      ? onStudioAction(hasTodayVlog ? 'progress' : 'vlogs', {
                          openRecorder: !hasTodayVlog,
                        })
                      : onNavigate('studio')
                  }
                  className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left text-xs transition-colors"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                  }}
                >
                  <span className="inline-flex items-center gap-1.5 font-medium" style={{ color: 'var(--text-primary)' }}>
                    <Clapperboard className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
                    {hasTodayVlog ? 'Today’s vlog logged' : 'Record daily vlog'} · {dueVocabCount} due
                  </span>
                  <span className="font-mono text-[10px]" style={{ color: 'var(--accent-to)' }}>
                    {studioSessions.length} sessions
                  </span>
                </button>
              </div>
            )}

            {/* Top 3 Priorities with Guided Empty State */}
            {top3Tasks.length === 0 ? (
              <div
                className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-4 py-8 text-center"
                style={{
                  borderColor: 'var(--border-strong)',
                  background: 'var(--card-muted)',
                }}
              >
                <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                  Your day is wide open
                </p>
                <p className="max-w-xs text-xs" style={{ color: 'var(--text-muted)' }}>
                  Pin your 3 non-negotiable tasks or jump straight into a 25-minute deep work block.
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('day-planner')}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Top 3 Priorities
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('day-planner')}
                    className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-medium"
                    style={{
                      background: 'var(--card)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Timer className="h-3.5 w-3.5" />
                    Start 25m Focus
                  </button>
                </div>
              </div>
            ) : (
              <ul className="space-y-2">
                {top3Tasks.map((task) => (
                  <li
                    key={task.id}
                    className="flex items-start gap-3 rounded-xl border px-3.5 py-3 transition-colors"
                    style={{
                      background: task.completed ? 'var(--positive-soft)' : 'var(--card-muted)',
                      borderColor: task.completed ? 'var(--positive)' : 'var(--border)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleTop3(task.id)}
                      aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
                      className="mt-0.5 shrink-0"
                    >
                      {task.completed ? (
                        <CheckCircle2 className="h-4.5 w-4.5" style={{ color: 'var(--positive)' }} />
                      ) : (
                        <Circle className="h-4.5 w-4.5" style={{ color: 'var(--text-muted)' }} />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <p
                        className={`text-sm font-medium ${task.completed ? 'line-through opacity-70' : ''}`}
                        style={{ color: 'var(--text-primary)' }}
                      >
                        {task.title}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span style={{ color: 'var(--text-muted)' }}>{task.timeSlot}</span>
                        <span className={`rounded-md border px-2 py-0.5 font-medium ${PLANNER_BADGE_CLASSES[task.category]}`}>
                          {task.category}
                        </span>
                        <span className={`rounded-md border px-2 py-0.5 font-medium ${PRIORITY_BADGE_CLASSES[task.priority]}`}>
                          {task.priority}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        {/* Active Learning Course Card */}
        <section className="glass-card flex flex-col justify-between gap-5 rounded-2xl p-5 sm:p-6 lg:col-span-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                <GraduationCap className="h-4 w-4" style={{ color: 'var(--accent-from)' }} />
                Active Course
              </span>
              {activeCourse && (
                <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${SUBJECT_BADGE_CLASSES[activeCourse.subject]}`}>
                  {activeCourse.subject}
                </span>
              )}
            </div>

            {activeCourse ? (
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-display text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    {activeCourse.topic}
                  </p>
                  <span className="text-sm font-bold tabular-nums" style={{ color: 'var(--accent-from)' }}>
                    {coursePct}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full" style={{ background: 'var(--card-muted)' }}>
                  <div
                    className="brand-gradient-line h-full rounded-full transition-all duration-500"
                    style={{ width: `${coursePct}%` }}
                  />
                </div>
                {nextStep && (
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Up next: <strong style={{ color: 'var(--text-primary)' }}>{nextStep.title}</strong>
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Launch any topic in Academic Tutor to build a zero-to-pro roadmap.
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={() => onNavigate('academic-tutor')}
            className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-semibold"
          >
            Continue Learning
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </section>
      </div>
    </div>
  )
}
