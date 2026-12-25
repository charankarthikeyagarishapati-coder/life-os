import { motion } from 'framer-motion'
import type { NavItem, ViewId } from '../types/navigation'

interface MobileNavProps {
  items: NavItem[]
  activeView: ViewId
  onSelectView: (id: ViewId) => void
}

export function MobileNav({ items, activeView, onSelectView }: MobileNavProps) {
  return (
    <nav
      aria-label="Mobile navigation"
      className="mobile-bottom-dock no-print fixed inset-x-0 bottom-0 z-30 border-t md:hidden"
      style={{
        background: 'var(--dock-bg)',
        borderColor: 'var(--border)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        paddingBottom: 'max(env(safe-area-inset-bottom), 8px)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <div className="grid grid-cols-6 px-1 pt-1">
        {items.map((item) => {
          const Icon = item.icon
          const isActive = item.id === activeView

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className="relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10.5px] font-medium transition-colors"
              style={{
                color: isActive ? 'var(--accent-from)' : 'var(--text-secondary)',
              }}
            >
              {isActive && (
                <motion.span
                  layoutId="mobile-dock-indicator"
                  transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  aria-hidden="true"
                  className="brand-gradient-line absolute top-0 h-[2.5px] w-7 rounded-full"
                  style={{ boxShadow: '0 2px 10px var(--accent-from)' }}
                />
              )}
              <Icon className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap leading-tight">{item.shortLabel}</span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
