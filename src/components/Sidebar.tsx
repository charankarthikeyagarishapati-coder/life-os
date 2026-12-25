import { motion } from 'framer-motion'
import {
  Cloud,
  CloudOff,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
} from 'lucide-react'
import { useAuthSync } from '../context/useAuthSync'
import type { NavItem, ViewId } from '../types/navigation'
import { AppearancePopover } from './ui/AppearancePopover'
import { LifeOSLogo } from './ui/LifeOSLogo'

interface SidebarProps {
  items: NavItem[]
  activeView: ViewId
  onSelectView: (id: ViewId) => void
  onOpenCommandPalette: () => void
}

export function Sidebar({
  items,
  activeView,
  onSelectView,
  onOpenCommandPalette,
}: SidebarProps) {
  const {
    user,
    syncStatus,
    syncMessage,
    openAuthModal,
    signOut,
    triggerManualSync,
  } = useAuthSync()

  const statusColor =
    syncStatus === 'synced'
      ? 'var(--positive)'
      : syncStatus === 'syncing'
        ? 'var(--warning)'
        : syncStatus === 'error'
          ? 'var(--danger)'
          : 'var(--text-muted)'

  const statusLabel =
    syncStatus === 'synced'
      ? 'Synced'
      : syncStatus === 'syncing'
        ? 'Syncing...'
        : syncStatus === 'error'
          ? 'Sync Issue'
          : 'Local Only'

  return (
    <aside
      className="no-print fixed inset-y-0 left-0 z-30 hidden w-[238px] flex-col border-r md:flex"
      style={{
        background: 'var(--sidebar-bg)',
        borderColor: 'var(--border)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      {/* Brand */}
      <div
        className="flex h-14 items-center border-b px-4"
        style={{ borderColor: 'var(--border)' }}
      >
        <button
          type="button"
          onClick={() => onSelectView('overview')}
          className="focus:outline-none"
        >
          <LifeOSLogo size={28} />
        </button>
      </div>

      {/* Ctrl+K Quick Command Search */}
      <div className="px-3 pb-2 pt-4">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs transition-colors"
          style={{
            background: 'var(--card)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <span>Quick search...</span>
          </span>
          <kbd
            className="rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium"
            style={{
              background: 'var(--kbd-bg)',
              borderColor: 'var(--border)',
              color: 'var(--text-muted)',
            }}
          >
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Navigation */}
      <nav aria-label="Primary navigation" className="flex-1 space-y-0.5 px-3 py-3">
        <p
          className="mb-2 px-2.5 text-[10px] font-semibold uppercase tracking-widest"
          style={{ color: 'var(--text-muted)' }}
        >
          Workspace
        </p>

        {items.map((item) => {
          const Icon = item.icon
          const isActive = item.id === activeView

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors focus:outline-none"
              style={{
                color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                  aria-hidden="true"
                  className="absolute inset-0 rounded-lg border"
                  style={{
                    background: 'var(--accent-soft)',
                    borderColor: 'var(--accent-border)',
                  }}
                />
              )}
              <span className="relative z-10 flex items-center gap-2.5 truncate">
                <Icon
                  className="h-4 w-4 shrink-0 transition-colors"
                  style={{ color: isActive ? 'var(--accent-from)' : 'var(--text-muted)' }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {isActive && (
                <span
                  aria-hidden="true"
                  className="relative z-10 h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent-from), var(--accent-to))',
                  }}
                />
              )}
            </button>
          )
        })}
      </nav>

      {/* Appearance Popover & Cloud Sync Card */}
      <div
        className="space-y-2 border-t p-3"
        style={{ borderColor: 'var(--border)' }}
      >
        <AppearancePopover placement="top-left" />

        <div
          className="glass-card space-y-2.5 rounded-xl p-3"
          title={syncMessage || statusLabel}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold"
              style={{
                background:
                  syncStatus === 'synced'
                    ? 'var(--positive-soft)'
                    : syncStatus === 'syncing'
                      ? 'var(--warning-soft)'
                      : syncStatus === 'error'
                        ? 'var(--danger-soft)'
                        : 'var(--card-muted)',
                color: statusColor,
              }}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${syncStatus === 'syncing' ? 'animate-pulse' : ''}`}
                style={{ backgroundColor: statusColor }}
              />
              {statusLabel}
            </span>
            {user && (
              <button
                type="button"
                onClick={() => void triggerManualSync()}
                title="Sync now"
                aria-label="Sync now"
                className="rounded p-1 transition-colors"
                style={{ color: 'var(--text-muted)' }}
              >
                {syncStatus === 'syncing' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <span
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border"
              style={{
                background: 'var(--card-muted)',
                borderColor: 'var(--border)',
              }}
            >
              {user ? (
                <Cloud className="h-3.5 w-3.5" style={{ color: 'var(--positive)' }} />
              ) : (
                <CloudOff className="h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
              )}
            </span>
            <p
              className="truncate text-[11px]"
              style={{ color: 'var(--text-secondary)' }}
              title={user?.email ?? syncMessage}
            >
              {user ? user.email : 'Offline local storage'}
            </p>
          </div>

          {user ? (
            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium transition-colors"
              style={{
                background: 'var(--card-muted)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="btn-primary inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign in to sync
            </button>
          )}
        </div>
      </div>
    </aside>
  )
}
