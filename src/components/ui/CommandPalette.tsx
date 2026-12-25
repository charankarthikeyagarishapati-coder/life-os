import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowRight,
  BarChart3,
  BookMarked,
  CalendarClock,
  CalendarDays,
  Clapperboard,
  Cloud,
  FileUp,
  GraduationCap,
  LayoutDashboard,
  Mic,
  Moon,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Sun,
  Target,
  Video,
  Wallet,
  X,
} from 'lucide-react'
import { useVisuals } from '../../context/useVisuals'
import type { ViewId } from '../../types/navigation'
import type { StudioSubTab } from '../../types/studio'

export type MoneyCommandType =
  | 'add-expense'
  | 'upload-statement'
  | 'clarify-misc'
  | 'open-reports'
  | 'ask-copilot'
  | 'switch-month'
  | 'all-months'

export interface CommandItem {
  id: string
  label: string
  group: string
  keywords?: string
  shortcut?: string
  view?: ViewId
  moneyCommand?: { type: MoneyCommandType; month?: string }
  studioAction?: { subTab: StudioSubTab; openRecorder?: boolean; createNewNote?: boolean }
  action?: () => void
  icon: typeof LayoutDashboard
}

interface CommandPaletteProps {
  open: boolean
  onClose: () => void
  onNavigate: (view: ViewId) => void
  onMoneyCommand?: (type: MoneyCommandType, month?: string) => void
  onStudioAction?: (subTab: StudioSubTab, opts?: { openRecorder?: boolean; createNewNote?: boolean }) => void
  onOpenAuth: () => void
}

export function CommandPalette({
  open,
  onClose,
  onNavigate,
  onMoneyCommand,
  onStudioAction,
  onOpenAuth,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const { resolvedTheme, motionMode, toggleTheme, cycleMotionMode } = useVisuals()

  const commands = useMemo<CommandItem[]>(
    () => [
      { id: 'nav-overview', label: 'Go to Overview', group: 'Navigation', keywords: 'home bento dashboard', view: 'overview', icon: LayoutDashboard },
      { id: 'nav-money', label: 'Go to Money Manager', group: 'Navigation', keywords: 'expenses budget udhaar finance', view: 'money-manager', icon: Wallet },
      { id: 'nav-tutor', label: 'Go to Academic Tutor', group: 'Navigation', keywords: 'study room revision vault courses', view: 'academic-tutor', icon: GraduationCap },
      { id: 'nav-planner', label: 'Go to Day Planner', group: 'Navigation', keywords: 'tasks schedule priorities pomodoro', view: 'day-planner', icon: CalendarClock },
      { id: 'nav-productivity', label: 'Go to Productivity', group: 'Navigation', keywords: 'habits workout jogging water sleep streak', view: 'self-productivity', icon: Target },
      { id: 'nav-studio', label: 'Open Studio', group: 'Navigation', keywords: 'notes vlog english coach speaking vocab', view: 'studio', icon: Clapperboard },

      { id: 'stu-new-note', label: 'New Daily Note', group: 'Studio', keywords: 'smart note reflection write dictate', studioAction: { subTab: 'notes', createNewNote: true }, icon: NotebookPen },
      { id: 'stu-record-vlog', label: 'Record Daily Vlog', group: 'Studio', keywords: 'camera video reflection record', studioAction: { subTab: 'vlogs', openRecorder: true }, icon: Video },
      { id: 'stu-practice-en', label: 'Practice English Speaking', group: 'Studio', keywords: 'coach telugu cinema prep roleplay', studioAction: { subTab: 'coach' }, icon: Mic },
      { id: 'stu-vocab-bank', label: 'Review Word / Mistake Bank', group: 'Studio', keywords: 'vocab spaced repetition cards', studioAction: { subTab: 'progress' }, icon: BookMarked },

      { id: 'act-add-expense', label: 'Add Expense / Daily Note', group: 'Money Actions', keywords: 'log spend manual', moneyCommand: { type: 'add-expense' }, icon: Plus },
      { id: 'act-upload-statement', label: 'Upload Bank Statement (CSV / PDF)', group: 'Money Actions', keywords: 'import bank union pdf csv', moneyCommand: { type: 'upload-statement' }, icon: FileUp },
      { id: 'act-clarify-misc', label: 'Clarify Miscellaneous Transactions', group: 'Money Actions', keywords: 'review pending misc udhaar split', moneyCommand: { type: 'clarify-misc' }, icon: Sparkles },
      { id: 'act-open-reports', label: 'Open Custom Date-Range Reports', group: 'Money Actions', keywords: 'export pdf csv print summary', moneyCommand: { type: 'open-reports' }, icon: BarChart3 },
      { id: 'act-ask-copilot', label: 'Ask Money AI Copilot', group: 'Money Actions', keywords: 'chat gemini insights budget', moneyCommand: { type: 'ask-copilot' }, icon: Sparkles },

      { id: 'mon-2026-11', label: 'Switch Money Month → 2026-11', group: 'Switch Month', keywords: 'november 2026-11 bank', moneyCommand: { type: 'switch-month', month: '2026-11' }, icon: CalendarDays },
      { id: 'mon-2026-12', label: 'Switch Money Month → 2026-12', group: 'Switch Month', keywords: 'december 2026-12 current', moneyCommand: { type: 'switch-month', month: '2026-12' }, icon: CalendarDays },
      { id: 'mon-all', label: 'Show All Months in Money Manager', group: 'Switch Month', keywords: 'all history transactions', moneyCommand: { type: 'all-months' }, icon: CalendarDays },

      {
        id: 'pref-theme',
        label: resolvedTheme === 'dark' ? 'Switch to Alabaster (Light) Theme' : 'Switch to Obsidian (Dark) Theme',
        group: 'Appearance',
        keywords: 'dark light theme color obsidian alabaster',
        action: toggleTheme,
        icon: resolvedTheme === 'dark' ? Sun : Moon,
      },
      {
        id: 'pref-3d',
        label: `Cycle 3D Motion (current: ${motionMode.toUpperCase()})`,
        group: 'Appearance',
        keywords: '3d webgl aurora animation subtle off full',
        action: cycleMotionMode,
        icon: Sparkles,
      },
      {
        id: 'act-cloud-sync',
        label: 'Cloud Sync & Account',
        group: 'Account',
        keywords: 'supabase sign in login offline sync',
        action: onOpenAuth,
        icon: Cloud,
      },
    ],
    [resolvedTheme, motionMode, toggleTheme, cycleMotionMode, onOpenAuth],
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return commands.filter(
      (cmd) =>
        !q ||
        cmd.label.toLowerCase().includes(q) ||
        cmd.group.toLowerCase().includes(q) ||
        (cmd.keywords ?? '').toLowerCase().includes(q),
    )
  }, [commands, query])

  const safeIndex = Math.min(activeIndex, Math.max(0, filtered.length - 1))

  const execute = (cmd: CommandItem) => {
    if (cmd.moneyCommand && onMoneyCommand) {
      onMoneyCommand(cmd.moneyCommand.type, cmd.moneyCommand.month)
    } else if (cmd.studioAction && onStudioAction) {
      onStudioAction(cmd.studioAction.subTab, {
        openRecorder: cmd.studioAction.openRecorder,
        createNewNote: cmd.studioAction.createNewNote,
      })
    } else if (cmd.view) {
      onNavigate(cmd.view)
    }
    if (cmd.action) cmd.action()
    setQuery('')
    setActiveIndex(0)
    onClose()
  }

  useEffect(() => {
    if (!open) return
    const id = window.setTimeout(() => inputRef.current?.focus(), 20)
    return () => window.clearTimeout(id)
  }, [open])

  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Global Command Palette"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-[12vh] backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            onClose()
          } else if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActiveIndex((i) => Math.min(filtered.length - 1, i + 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActiveIndex((i) => Math.max(0, i - 1))
          } else if (e.key === 'Enter' && filtered[safeIndex]) {
            e.preventDefault()
            execute(filtered[safeIndex])
          }
        }}
        className="glass-elevated w-full max-w-xl overflow-hidden rounded-2xl"
      >
        <div
          className="flex items-center gap-3 border-b px-4 py-3.5"
          style={{ borderColor: 'var(--border)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-from)' }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setActiveIndex(0)
            }}
            placeholder="Jump to pages, months, quick actions, or toggle theme..."
            className="w-full bg-transparent text-sm focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command search"
            className="rounded-md p-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <li
              className="px-3 py-8 text-center text-sm"
              style={{ color: 'var(--text-muted)' }}
            >
              No matching commands found.
            </li>
          ) : (
            filtered.map((cmd, idx) => {
              const Icon = cmd.icon
              const isSelected = idx === safeIndex
              return (
                <li key={cmd.id}>
                  <button
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => execute(cmd)}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-sm transition-colors"
                    style={
                      isSelected
                        ? {
                            background: 'var(--accent-soft)',
                            color: 'var(--text-primary)',
                            boxShadow: 'inset 0 0 0 1px var(--accent-border)',
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <Icon
                        className="h-4 w-4 shrink-0"
                        style={{
                          color: isSelected ? 'var(--accent-from)' : 'var(--text-muted)',
                        }}
                      />
                      <span className="truncate font-medium">{cmd.label}</span>
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1.5 text-[11px]"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {cmd.group}
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </button>
                </li>
              )
            })
          )}
        </ul>

        <div
          className="flex items-center justify-between border-t px-4 py-2 text-[10px]"
          style={{
            borderColor: 'var(--border)',
            background: 'var(--card-muted)',
            color: 'var(--text-muted)',
          }}
        >
          <span>Use ↑ ↓ to navigate · Enter to run</span>
          <span>Esc to close</span>
        </div>
      </div>
    </div>
  )
}
