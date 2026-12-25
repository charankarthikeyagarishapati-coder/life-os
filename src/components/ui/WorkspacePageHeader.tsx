import type { ReactNode } from 'react'
import { motion } from 'framer-motion'

export interface WorkspaceTab<T extends string = string> {
  id: T
  label: string
  badge?: number | string
}

interface WorkspacePageHeaderProps<T extends string = string> {
  pageName: string
  title: string
  subtitle?: string
  actions?: ReactNode
  tabs?: Array<WorkspaceTab<T>>
  activeTab?: T
  onTabChange?: (tab: T) => void
}

export function WorkspacePageHeader<T extends string = string>({
  pageName,
  title,
  subtitle,
  actions,
  tabs,
  activeTab,
  onTabChange,
}: WorkspacePageHeaderProps<T>) {
  return (
    <header className="space-y-5">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            <span>Workspace</span>
            <span className="mx-1.5 opacity-50">/</span>
            <span style={{ color: 'var(--text-secondary)' }}>{pageName}</span>
          </p>
          <h1
            className="font-display text-2xl font-bold tracking-tight sm:text-[28px]"
            style={{ color: 'var(--text-primary)' }}
          >
            {title}
          </h1>
          {subtitle && (
            <p className="max-w-2xl text-sm" style={{ color: 'var(--text-secondary)' }}>
              {subtitle}
            </p>
          )}
        </div>

        {actions && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        )}
      </div>

      {tabs && tabs.length > 0 && onTabChange && (
        <nav
          aria-label={`${pageName} sections`}
          className="flex items-center gap-6 overflow-x-auto border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          {tabs.map((tab) => {
            const isActive = tab.id === activeTab
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className="relative inline-flex shrink-0 items-center gap-2 pb-3 text-sm font-medium transition-colors focus:outline-none"
                style={{
                  color: isActive ? 'var(--text-primary)' : 'var(--text-muted)',
                }}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== 0 && (
                  <span
                    className="rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                    style={
                      isActive
                        ? {
                            background: 'var(--accent-soft)',
                            color: 'var(--accent-from)',
                          }
                        : {
                            background: 'var(--card-muted)',
                            color: 'var(--text-secondary)',
                          }
                    }
                  >
                    {tab.badge}
                  </span>
                )}
                {isActive && (
                  <motion.span
                    layoutId={`ws-tab-underline-${pageName}`}
                    transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                    aria-hidden="true"
                    className="brand-gradient-line absolute inset-x-0 bottom-0 h-[2.5px] rounded-full"
                  />
                )}
              </button>
            )
          })}
        </nav>
      )}
    </header>
  )
}
