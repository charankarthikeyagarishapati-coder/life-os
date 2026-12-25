import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  Circle,
  Pause,
  Play,
  Plus,
  Sparkles,
  Square,
  Timer,
  Trash2,
  X,
} from 'lucide-react'
import {
  CATEGORY_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
  formatReadableDate,
  getTodayISO,
  shiftDateISO,
} from '../../data/plannerConstants'
import { plannerStorage } from '../../services/plannerStorage'
import { productivityStorage } from '../../services/productivityStorage'
import {
  workspaceMetaStorage,
  type BacklogItem,
  type RoutineTemplate,
  type WorkspaceMetaState,
} from '../../services/workspaceMetaStorage'
import type {
  PlannerState,
  PlannerTask,
  TaskCategory,
  TaskPriority,
} from '../../types/planner'
import { computeDayPlannerStats, isTaskCompleted } from '../../utils/plannerStats'
import { KpiStrip } from '../ui/KpiStrip'
import { WorkspacePageHeader } from '../ui/WorkspacePageHeader'
import { AddTaskPanel } from './AddTaskPanel'
import {
  AiAutoScheduleModal,
  type SuggestedScheduledTask,
} from './AiAutoScheduleModal'
import { RoutineTemplatesTab } from './RoutineTemplatesTab'
import { detectLiveRoutineSlot } from './timeSlotUtils'

type PlannerTab = 'today' | 'templates'

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export function DayPlannerView() {
  const [state, setState] = useState<PlannerState>(() =>
    plannerStorage.loadState(),
  )
  const [meta, setMeta] = useState<WorkspaceMetaState>(() =>
    workspaceMetaStorage.load(),
  )
  const [activeTab, setActiveTab] = useState<PlannerTab>('today')
  const todayISO = getTodayISO()
  const [selectedDate, setSelectedDate] = useState<string>(todayISO)
  const [showAddTaskModal, setShowAddTaskModal] = useState(false)
  const [showAiScheduleModal, setShowAiScheduleModal] = useState(false)
  const [backlogInput, setBacklogInput] = useState('')
  const [toast, setToast] = useState<string | null>(null)
  const [rolloverPulse, setRolloverPulse] = useState(0)

  // Live clock (ticks every minute for live active slot highlight)
  const [nowMinutes, setNowMinutes] = useState(() => {
    const n = new Date()
    return n.getHours() * 60 + n.getMinutes()
  })

  // Built-in Pomodoro Focus Timer (25m / 50m)
  const [focusTask, setFocusTask] = useState<PlannerTask | null>(null)
  const [focusDurationMin, setFocusDurationMin] = useState<25 | 50>(25)
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60)
  const [timerRunning, setTimerRunning] = useState(false)

  useEffect(() => {
    plannerStorage.saveState(state)
  }, [state])

  useEffect(() => {
    workspaceMetaStorage.save(meta)
  }, [meta])

  useEffect(() => {
    const interval = window.setInterval(() => {
      const n = new Date()
      setNowMinutes(n.getHours() * 60 + n.getMinutes())
    }, 60_000)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!timerRunning || !focusTask) return
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false)
          const updated = workspaceMetaStorage.addFocusMinutes(
            todayISO,
            focusDurationMin,
          )
          setMeta(updated)
          setToast(
            `Focus complete! Logged ${focusDurationMin}m & checked off Deep Work in Productivity.`,
          )
          return 0
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerRunning, focusTask, focusDurationMin, todayISO])

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur))
    }, 3400)
  }

  const dayRoutine = plannerStorage.getRoutineForDate(state, selectedDate)
  const liveSlot = useMemo(
    () =>
      selectedDate === todayISO
        ? detectLiveRoutineSlot(dayRoutine, nowMinutes)
        : { currentBlock: null, nextBlock: dayRoutine[0] ?? null, progressPct: 0 },
    [dayRoutine, nowMinutes, selectedDate, todayISO],
  )

  const plannerStats = useMemo(
    () => computeDayPlannerStats(state.tasks, selectedDate),
    [state.tasks, selectedDate],
  )
  const {
    top3Tasks,
    otherTasks,
    top3Done,
    top3Total,
    top3Pct,
    totalDone,
    totalCount,
    incompleteCount,
  } = plannerStats
  const focusMinutesToday = meta.focusMinutesByDate[selectedDate] ?? 0
  const rolledOverSet = useMemo(
    () => new Set(meta.rolledOverTaskIds),
    [meta.rolledOverTaskIds],
  )

  const handleToggleRoutine = (blockId: string) => {
    const targetBlock = dayRoutine.find((b) => b.id === blockId)
    const nextCompleted = targetBlock ? !targetBlock.completed : false

    setState((prev) => {
      const cur = plannerStorage.getRoutineForDate(prev, selectedDate)
      return {
        ...prev,
        routinesByDate: {
          ...prev.routinesByDate,
          [selectedDate]: cur.map((b) =>
            b.id === blockId ? { ...b, completed: !b.completed } : b,
          ),
        },
      }
    })

    // Cross-module sync: checking off Morning Jogging auto-syncs to Productivity!
    if (targetBlock && /jog/i.test(targetBlock.title)) {
      const logs = productivityStorage.loadLogs()
      const log = productivityStorage.getLogForDate(logs, selectedDate)
      productivityStorage.saveLogs({
        ...logs,
        [selectedDate]: {
          ...log,
          jogging: {
            ...log.jogging,
            completed: nextCompleted,
            durationMin: nextCompleted && log.jogging.durationMin === 0 ? 40 : log.jogging.durationMin,
          },
        },
      })
      if (nextCompleted) {
        showToast('Morning Jogging synced to Productivity!')
      }
    }
  }

  const handleAddTask = (input: {
    title: string
    timeSlot: string
    category: TaskCategory
    priority: TaskPriority
    isTop3: boolean
  }) => {
    const task: PlannerTask = {
      id: makeId('task'),
      date: selectedDate,
      title: input.title,
      timeSlot: input.timeSlot,
      category: input.category,
      priority: input.priority,
      isTop3: input.isTop3,
      completed: false,
      createdAt: new Date().toISOString(),
    }
    setState((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }))
    setShowAddTaskModal(false)
    showToast(`Added "${input.title}".`)
  }

  const handleApplyAiTasks = (items: SuggestedScheduledTask[]) => {
    const created: PlannerTask[] = items.map((item) => ({
      id: makeId('task-ai'),
      date: selectedDate,
      title: item.title,
      timeSlot: item.timeSlot,
      category: item.category,
      priority: item.priority,
      isTop3: false,
      completed: false,
      createdAt: new Date().toISOString(),
    }))
    setState((prev) => ({ ...prev, tasks: [...created, ...prev.tasks] }))
    showToast(`Scheduled ${created.length} task(s) into open slots.`)
  }

  const handleToggleComplete = (id: string) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) =>
        t.id === id ? { ...t, completed: !t.completed } : t,
      ),
    }))
  }

  const handleMoveIncompleteToTomorrow = () => {
    const nextDate = shiftDateISO(selectedDate, 1)
    if (incompleteCount === 0) {
      showToast('No incomplete tasks to move.')
      return
    }
    const movedIds: string[] = []
    setState((prev) => {
      let slotsLeft = Math.max(
        0,
        3 - prev.tasks.filter((t) => t.date === nextDate && t.isTop3).length,
      )
      const tasks = prev.tasks.map((t) => {
        if (t.date === selectedDate && !t.completed) {
          movedIds.push(t.id)
          const keepTop3 = t.isTop3 && slotsLeft > 0
          if (keepTop3) slotsLeft -= 1
          return { ...t, date: nextDate, isTop3: keepTop3 }
        }
        return t
      })
      return { ...prev, tasks }
    })
    setMeta((prev) => ({
      ...prev,
      rolledOverTaskIds: Array.from(
        new Set([...prev.rolledOverTaskIds, ...movedIds]),
      ),
    }))
    setRolloverPulse((p) => p + 1)
    showToast(
      `Moved ${incompleteCount} incomplete task(s) to ${formatReadableDate(nextDate)} (tagged Rolled Over).`,
    )
  }

  const handleAddBacklog = (e: React.FormEvent) => {
    e.preventDefault()
    const title = backlogInput.trim()
    if (!title) return
    const item: BacklogItem = {
      id: makeId('bl'),
      title,
      category: 'Personal',
      priority: 'Medium',
      createdAt: new Date().toISOString(),
    }
    setMeta((prev) => ({ ...prev, backlog: [item, ...prev.backlog] }))
    setBacklogInput('')
  }

  const handlePromoteBacklogToTop3 = (item: BacklogItem) => {
    if (top3Tasks.length >= 3) {
      showToast('Top 3 is full — complete or unpin one priority first.')
      return
    }
    const task: PlannerTask = {
      id: makeId('task'),
      date: selectedDate,
      title: item.title,
      timeSlot: 'Anytime',
      category: item.category,
      priority: item.priority,
      isTop3: true,
      completed: false,
      createdAt: new Date().toISOString(),
    }
    setState((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }))
    setMeta((prev) => ({
      ...prev,
      backlog: prev.backlog.filter((b) => b.id !== item.id),
    }))
    showToast(`Promoted "${item.title}" to Top 3.`)
  }

  const handleStartFocus = (task: PlannerTask, mins: 25 | 50) => {
    setFocusTask(task)
    setFocusDurationMin(mins)
    setSecondsLeft(mins * 60)
    setTimerRunning(true)
  }

  const handleLogFocusEarly = () => {
    const elapsedMin = Math.max(
      1,
      Math.round((focusDurationMin * 60 - secondsLeft) / 60),
    )
    setMeta(workspaceMetaStorage.addFocusMinutes(selectedDate, elapsedMin))
    setTimerRunning(false)
    setFocusTask(null)
    showToast(`Logged ${elapsedMin}m focus & synced Deep Work habit!`)
  }

  const handleUpdateTemplate = (tpl: RoutineTemplate) => {
    setMeta((prev) => ({
      ...prev,
      routineTemplates: { ...prev.routineTemplates, [tpl.id]: tpl },
    }))
  }

  const handleApplyTemplate = (tpl: RoutineTemplate) => {
    setState((prev) => ({
      ...prev,
      routinesByDate: {
        ...prev.routinesByDate,
        [selectedDate]: tpl.blocks.map((b) => ({ ...b, completed: false })),
      },
    }))
    setActiveTab('today')
    showToast(`Applied "${tpl.name}" template to ${formatReadableDate(selectedDate)}.`)
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="space-y-6">
      <WorkspacePageHeader<PlannerTab>
        pageName="Day Planner"
        title="Day Planner"
        subtitle="Stay anchored to your live slot, Top 3 priorities, and deep focus blocks."
        tabs={[
          { id: 'today', label: 'Today' },
          { id: 'templates', label: 'Routine Templates' },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        actions={
          <>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-2 text-xs text-slate-200">
              <CalendarDays className="h-3.5 w-3.5 text-slate-400" />
              <input
                type="date"
                aria-label="Select date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowAiScheduleModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#11161f] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40 hover:text-emerald-300"
            >
              <Sparkles className="h-3.5 w-3.5" />
              AI Auto-Schedule
            </button>
            <button
              type="button"
              onClick={() => setShowAddTaskModal(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Task
            </button>
          </>
        }
      />

      {/* Strict 3-Card KPI Strip */}
      <KpiStrip
        items={[
          {
            id: 'planner-top3',
            label: 'Priorities Done',
            value: `${top3Done} / ${top3Total || 3}`,
            meta: `${top3Pct}% · ${totalDone} of ${totalCount} total tasks done`,
          },
          {
            id: 'planner-slot',
            label: 'Current Slot',
            value: liveSlot.currentBlock
              ? liveSlot.currentBlock.title
              : 'Open Slot',
            meta: liveSlot.nextBlock
              ? `Up Next: ${liveSlot.nextBlock.timeLabel} · ${liveSlot.nextBlock.title}`
              : 'All routine blocks finished for today',
            valueClassName: 'text-emerald-400 text-xl truncate',
          },
          {
            id: 'planner-focus',
            label: 'Focus Minutes',
            value: `${focusMinutesToday} min`,
            meta: 'Logged via Pomodoro timers today',
          },
        ]}
      />

      {toast && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>{toast}</span>
        </div>
      )}

      {/* Active Inline Pomodoro Bar */}
      {focusTask && (
        <div className="flex flex-col gap-3 rounded-xl border border-emerald-500/40 bg-[#11161f] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <Timer className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-100">
                Focusing on: {focusTask.title}
              </p>
              <p className="text-xs text-slate-400">
                {focusDurationMin}m Pomodoro · Auto-syncs Deep Work habit
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="font-mono text-xl font-semibold tabular-nums text-emerald-400">
              {mm}:{ss}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((prev) => !prev)}
              className="rounded-lg border border-[#263042] bg-[#0d1118] p-2 text-slate-200 hover:text-white"
              aria-label={timerRunning ? 'Pause timer' : 'Resume timer'}
            >
              {timerRunning ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={handleLogFocusEarly}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Square className="h-3 w-3" />
              Finish &amp; Log
            </button>
          </div>
        </div>
      )}

      {activeTab === 'today' ? (
        <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Vertical Live Routine Timeline */}
          <section className="space-y-4 rounded-xl border border-[#1e2634] bg-[#11161f] p-5 lg:col-span-5">
            <div className="flex items-center justify-between border-b border-[#1e2634] pb-3">
              <h2 className="text-sm font-semibold text-slate-100">
                Routine Timeline
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('templates')}
                className="text-xs font-medium text-slate-400 hover:text-emerald-400"
              >
                Edit templates
              </button>
            </div>

            <ol className="space-y-2.5" style={{ perspective: '900px' }}>
              {dayRoutine.map((block) => {
                const isLive = liveSlot.currentBlock?.id === block.id
                return (
                  <motion.li
                    key={block.id}
                    initial={false}
                    animate={
                      isLive
                        ? { y: -2, rotateX: 2, scale: 1.015 }
                        : { y: 0, rotateX: 0, scale: 1 }
                    }
                    transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                    className={`rounded-lg border p-3.5 transition-colors ${
                      isLive
                        ? 'border-emerald-500/60 bg-emerald-500/5 shadow-lg shadow-emerald-950/30'
                        : block.completed
                          ? 'border-[#1e2634] bg-[#0d1118]/70 opacity-75'
                          : 'border-[#1e2634] bg-[#0d1118]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        type="button"
                        onClick={() => handleToggleRoutine(block.id)}
                        className="mt-0.5 shrink-0 focus:outline-none"
                        aria-label={`Toggle ${block.title}`}
                      >
                        {block.completed ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Circle
                            className={`h-4 w-4 ${
                              isLive ? 'text-emerald-400' : 'text-slate-500'
                            }`}
                          />
                        )}
                      </button>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium tabular-nums text-emerald-400">
                            {block.timeLabel}
                          </span>
                          {isLive && (
                            <span className="rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                              Live Now · {liveSlot.progressPct}%
                            </span>
                          )}
                        </div>
                        <p
                          className={`text-sm font-medium ${
                            block.completed
                              ? 'text-slate-400 line-through'
                              : 'text-slate-100'
                          }`}
                        >
                          {block.title}
                        </p>
                        <p className="text-xs text-slate-400">
                          {block.description}
                        </p>

                        {isLive && (
                          <div className="pt-1.5">
                            <div className="h-1 w-full overflow-hidden rounded-full bg-[#1a2230]">
                              <div
                                className="h-full rounded-full bg-emerald-400 transition-all"
                                style={{ width: `${liveSlot.progressPct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </motion.li>
                )
              })}
            </ol>
          </section>

          {/* Right: Top 3 Priorities + Focus Buttons + Quick Backlog + Rollover */}
          <div className="space-y-6 lg:col-span-7">
            <section className="space-y-4 rounded-xl border border-[#1e2634] bg-[#11161f] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1e2634] pb-3">
                <h2 className="text-sm font-semibold text-slate-100">
                  Top 3 Non-Negotiable Priorities
                </h2>
                <button
                  type="button"
                  disabled={incompleteCount === 0}
                  onClick={handleMoveIncompleteToTomorrow}
                  className="inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#0d1118] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300 disabled:opacity-45"
                >
                  Move Incomplete to Tomorrow ({incompleteCount})
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>

              {top3Tasks.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#263042] bg-[#0d1118] px-4 py-6 text-center text-xs text-slate-400">
                  Promote an item from the Backlog below or click + Add Task.
                </div>
              ) : (
                <motion.ul
                  key={`top3-${rolloverPulse}`}
                  initial={rolloverPulse > 0 ? { x: -12, opacity: 0.65 } : false}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ duration: 0.28, ease: 'easeOut' }}
                  className="space-y-2.5"
                >
                  {top3Tasks.map((task) => (
                    <li
                      key={task.id}
                      className={`flex flex-col gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center sm:justify-between ${
                        task.completed
                          ? 'border-emerald-500/25 bg-emerald-500/5'
                          : 'border-[#1e2634] bg-[#0d1118]'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => handleToggleComplete(task.id)}
                          aria-label={`Toggle ${task.title}`}
                          className="mt-0.5 shrink-0"
                        >
                          {task.completed ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                          ) : (
                            <Circle className="h-4 w-4 text-slate-400 hover:text-emerald-400" />
                          )}
                        </button>
                        <div className="min-w-0">
                          <p
                            className={`text-sm font-medium ${
                              task.completed
                                ? 'text-slate-400 line-through'
                                : 'text-slate-100'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="text-slate-400">
                              {task.timeSlot}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 font-medium ${CATEGORY_BADGE_CLASSES[task.category]}`}
                            >
                              {task.category}
                            </span>
                            {rolledOverSet.has(task.id) && (
                              <span className="rounded-md border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-medium text-amber-300">
                                Rolled Over
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {!task.completed && (
                        <div className="flex shrink-0 items-center gap-1.5 self-end sm:self-center">
                          <button
                            type="button"
                            onClick={() => handleStartFocus(task, 25)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/40"
                          >
                            <Timer className="h-3 w-3" />
                            25m
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartFocus(task, 50)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1 text-[11px] font-medium text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300"
                          >
                            50m
                          </button>
                        </div>
                      )}
                    </li>
                  ))}
                </motion.ul>
              )}

              {/* Other tasks for today */}
              {otherTasks.length > 0 && (
                <div className="space-y-2 border-t border-[#1e2634] pt-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Other Scheduled Tasks
                  </p>
                  <ul className="space-y-2">
                    {otherTasks.map((task) => {
                      const taskDone = isTaskCompleted(task)
                      return (
                        <li
                          key={task.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-[#1e2634] bg-[#0d1118] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <button
                              type="button"
                              onClick={() => handleToggleComplete(task.id)}
                              className="shrink-0"
                            >
                              {taskDone ? (
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                              ) : (
                                <Circle className="h-4 w-4 text-slate-500" />
                              )}
                            </button>
                            <div className="min-w-0">
                              <p
                                className={`truncate text-xs font-medium ${
                                  taskDone
                                    ? 'text-slate-400 line-through'
                                    : 'text-slate-200'
                                }`}
                              >
                                {task.title}
                              </p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="text-slate-400">
                                  {task.timeSlot}
                                </span>
                                <span
                                  className={`rounded border px-1.5 py-0 ${PRIORITY_BADGE_CLASSES[task.priority]}`}
                                >
                                  {task.priority}
                                </span>
                                {rolledOverSet.has(task.id) && (
                                  <span className="rounded border border-amber-500/35 bg-amber-500/10 px-1.5 text-amber-300">
                                    Rolled Over
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setState((prev) => ({
                                ...prev,
                                tasks: prev.tasks.filter((t) => t.id !== task.id),
                              }))
                            }
                            aria-label={`Delete ${task.title}`}
                            className="rounded p-1 text-slate-500 hover:text-red-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )}
            </section>

            {/* Quick Backlog Inbox */}
            <section className="space-y-3 rounded-xl border border-[#1e2634] bg-[#11161f] p-5">
              <h2 className="text-sm font-semibold text-slate-100">
                Quick Backlog Inbox
              </h2>

              <form onSubmit={handleAddBacklog} className="flex items-center gap-2">
                <input
                  type="text"
                  value={backlogInput}
                  onChange={(e) => setBacklogInput(e.target.value)}
                  placeholder="Capture an idea or errand for later..."
                  className="flex-1 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-lg border border-[#263042] bg-[#151c27] px-3 py-2 text-xs font-medium text-slate-200 hover:border-emerald-500/40"
                >
                  Add
                </button>
              </form>

              {meta.backlog.length === 0 ? (
                <p className="text-xs text-slate-500">Inbox clear.</p>
              ) : (
                <ul className="space-y-2">
                  {meta.backlog.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2634] bg-[#0d1118] px-3 py-2"
                    >
                      <span className="truncate text-xs text-slate-200">
                        {item.title}
                      </span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handlePromoteBacklogToTop3(item)}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-1 text-[10px] font-medium text-emerald-300 hover:bg-emerald-500/20"
                        >
                          <ArrowUpRight className="h-3 w-3" />
                          Top 3
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setMeta((prev) => ({
                              ...prev,
                              backlog: prev.backlog.filter((b) => b.id !== item.id),
                            }))
                          }
                          aria-label={`Remove ${item.title}`}
                          className="rounded p-1 text-slate-500 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      ) : (
        <RoutineTemplatesTab
          templates={meta.routineTemplates}
          onUpdateTemplate={handleUpdateTemplate}
          onApplyTemplateToDate={handleApplyTemplate}
          selectedDateLabel={formatReadableDate(selectedDate)}
        />
      )}

      {/* + Add Task Modal */}
      {showAddTaskModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Task"
          onClick={() => setShowAddTaskModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-100">
                Add Task for {formatReadableDate(selectedDate)}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddTaskModal(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <AddTaskPanel
                top3Count={top3Tasks.length}
                onAddTask={handleAddTask}
              />
            </div>
          </div>
        </div>
      )}

      {/* AI Auto-Schedule Modal */}
      <AiAutoScheduleModal
        open={showAiScheduleModal}
        routineBlocks={dayRoutine}
        onClose={() => setShowAiScheduleModal(false)}
        onApplyTasks={handleApplyAiTasks}
      />
    </div>
  )
}
