import { useEffect, useRef, useState } from 'react'
import { Monitor, Moon, SlidersHorizontal, Sparkles, Sun } from 'lucide-react'
import {
  useVisuals,
  type MotionMode,
  type ThemePreference,
} from '../../context/useVisuals'

interface AppearancePopoverProps {
  /** 'top-right' opens upward from sidebar footer; 'bottom-right' opens downward from mobile header */
  placement?: 'top-left' | 'bottom-right'
  compact?: boolean
}

const THEME_OPTIONS: Array<{
  id: ThemePreference
  label: string
  icon: typeof Moon
}> = [
  { id: 'dark', label: 'Obsidian', icon: Moon },
  { id: 'light', label: 'Alabaster', icon: Sun },
  { id: 'system', label: 'System', icon: Monitor },
]

const MOTION_OPTIONS: Array<{ id: MotionMode; label: string }> = [
  { id: 'full', label: 'Full' },
  { id: 'subtle', label: 'Subtle' },
  { id: 'off', label: 'Off' },
]

export function AppearancePopover({
  placement = 'top-left',
  compact = false,
}: AppearancePopoverProps) {
  const {
    themePreference,
    resolvedTheme,
    motionMode,
    webglSupported,
    reducedMotion,
    setThemePreference,
    setMotionMode,
  } = useVisuals()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('mousedown', onPointerDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onPointerDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label="Appearance settings"
        className={`flex items-center justify-between gap-2 rounded-lg border text-xs font-medium transition-colors ${
          compact ? 'min-h-[44px] min-w-[44px] justify-center p-2' : 'w-full px-3 py-2'
        }`}
        style={{
          background: 'var(--card)',
          borderColor: open ? 'var(--accent-border)' : 'var(--border)',
          color: 'var(--text-secondary)',
        }}
      >
        <span className="flex items-center gap-2">
          {resolvedTheme === 'dark' ? (
            <Moon className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
          ) : (
            <Sun className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
          )}
          {!compact && <span>Appearance</span>}
        </span>
        {!compact && (
          <span className="inline-flex items-center gap-1.5 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            <span>{resolvedTheme === 'dark' ? 'Obsidian' : 'Alabaster'}</span>
            <SlidersHorizontal className="h-3 w-3" />
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Theme and 3D motion"
          className={`glass-elevated absolute z-50 w-60 space-y-3 rounded-xl p-3.5 ${
            placement === 'top-left'
              ? 'bottom-full left-0 mb-2'
              : 'right-0 top-full mt-2'
          }`}
        >
          <div className="space-y-1.5">
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Theme
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-lg p-1" style={{ background: 'var(--card-muted)' }}>
              {THEME_OPTIONS.map((opt) => {
                const Icon = opt.icon
                const active = themePreference === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setThemePreference(opt.id)}
                    className="flex flex-col items-center gap-1 rounded-md px-1.5 py-1.5 text-[10px] font-medium transition-colors"
                    style={
                      active
                        ? {
                            background: 'var(--btn-primary)',
                            color: '#FFFFFF',
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <Sparkles className="h-3 w-3" style={{ color: 'var(--accent-from)' }} />
              3D Motion
            </p>
            <div className="grid grid-cols-3 gap-1 rounded-lg p-1" style={{ background: 'var(--card-muted)' }}>
              {MOTION_OPTIONS.map((opt) => {
                const active = motionMode === opt.id
                const disabled = reducedMotion && opt.id !== 'off'
                return (
                  <button
                    key={opt.id}
                    type="button"
                    disabled={disabled}
                    onClick={() => setMotionMode(opt.id)}
                    className="rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors disabled:opacity-40"
                    style={
                      active
                        ? {
                            background: 'var(--accent-soft)',
                            color: 'var(--accent-from)',
                            boxShadow: 'inset 0 0 0 1px var(--accent-border)',
                          }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
            {(reducedMotion || !webglSupported) && (
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                {reducedMotion
                  ? 'Following system reduced-motion setting.'
                  : 'WebGL unavailable — using CSS Aurora fallback.'}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
