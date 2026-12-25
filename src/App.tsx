import { Suspense, lazy, useState } from 'react'
import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Cloud, CloudOff, Search } from 'lucide-react'
import { AuthModal } from './components/auth/AuthModal'
import { MobileNav } from './components/MobileNav'
import { MoneyManagerView } from './components/money/MoneyManagerView'
import { OverviewView } from './components/overview/OverviewView'
import { DayPlannerView } from './components/planner/DayPlannerView'
import { SelfProductivityView } from './components/productivity/SelfProductivityView'
import { Sidebar } from './components/Sidebar'
import { SceneBoundary } from './components/three/SceneBoundary'
import { AcademicTutorView } from './components/tutor/AcademicTutorView'
import { AppearancePopover } from './components/ui/AppearancePopover'
import {
  CommandPalette,
  type MoneyCommandType,
} from './components/ui/CommandPalette'
import { LifeOSLogo } from './components/ui/LifeOSLogo'
import { useAuthSync } from './context/useAuthSync'
import { useVisuals } from './context/useVisuals'
import { NAV_ITEMS } from './data/navigation'
import type { ViewId } from './types/navigation'
import type { StudioExternalAction, StudioSubTab } from './types/studio'

const LazyAmbientAurora3D = lazy(
  () => import('./components/three/AmbientAurora3D'),
)
const LazyStudio = lazy(() => import('./pages/Studio'))

export interface ExternalMoneyCommand {
  type: MoneyCommandType
  month?: string
  nonce: number
}

export function App() {
  const [activeView, setActiveView] = useState<ViewId>('overview')
  const [commandOpen, setCommandOpen] = useState(false)
  const [moneyCommand, setMoneyCommand] = useState<ExternalMoneyCommand | null>(null)
  const [studioAction, setStudioAction] = useState<StudioExternalAction | null>(null)
  const { user, syncStatus, dataVersion, openAuthModal } = useAuthSync()
  const { use3D, motionMode, resolvedTheme } = useVisuals()

  const currentItem =
    NAV_ITEMS.find((item) => item.id === activeView) ?? NAV_ITEMS[0]

  // Hide bottom dock on mobile when keyboard opens inside a modal/drawer
  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      if (window.innerWidth >= 768) return
      const target = e.target as HTMLElement | null
      if (!target) return
      const isField = /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)
      if (isField && target.closest('[role="dialog"]')) {
        document.documentElement.classList.add('mobile-keyboard-open')
      }
    }
    const onFocusOut = () => {
      window.setTimeout(() => {
        const active = document.activeElement as HTMLElement | null
        const stillInModalField =
          active &&
          /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName) &&
          active.closest('[role="dialog"]')
        if (!stillInModalField) {
          document.documentElement.classList.remove('mobile-keyboard-open')
        }
      }, 60)
    }
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('focusout', onFocusOut)
    return () => {
      window.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('focusout', onFocusOut)
      document.documentElement.classList.remove('mobile-keyboard-open')
    }
  }, [])

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen((prev) => !prev)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleMoneyCommand = (type: MoneyCommandType, month?: string) => {
    setActiveView('money-manager')
    setMoneyCommand((prev) => ({
      type,
      month,
      nonce: (prev?.nonce ?? 0) + 1,
    }))
  }

  const handleStudioAction = (
    subTab: StudioSubTab,
    opts?: { openRecorder?: boolean; createNewNote?: boolean },
  ) => {
    setActiveView('studio')
    setStudioAction((prev) => ({
      subTab,
      openRecorder: opts?.openRecorder,
      createNewNote: opts?.createNewNote,
      nonce: (prev?.nonce ?? 0) + 1,
    }))
  }

  return (
    <div
      className="relative min-h-dvh"
      style={{ background: 'var(--canvas)', color: 'var(--text-primary)' }}
    >
      {/* Global Liquid Aurora Shader Backdrop (falls back to CSS mesh when 3D is Off) */}
      {use3D ? (
        <SceneBoundary
          fallback={
            <div
              aria-hidden="true"
              className="aurora-css-fallback no-print pointer-events-none fixed inset-0 z-0"
            />
          }
        >
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="aurora-css-fallback no-print pointer-events-none fixed inset-0 z-0"
              />
            }
          >
            <LazyAmbientAurora3D
              activeView={activeView}
              theme={resolvedTheme}
              subtle={motionMode === 'subtle'}
            />
          </Suspense>
        </SceneBoundary>
      ) : (
        <div
          aria-hidden="true"
          className="aurora-css-fallback no-print pointer-events-none fixed inset-0 z-0 opacity-75"
        />
      )}

      {/* Slim Desktop Sidebar */}
      <Sidebar
        items={NAV_ITEMS}
        activeView={activeView}
        onSelectView={setActiveView}
        onOpenCommandPalette={() => setCommandOpen(true)}
      />

      {/* Main Content Area */}
      <div className="relative z-10 flex min-h-dvh flex-col md:pl-[238px]">
        {/* Mobile Top Bar with Safe-Area Support & 44px Touch Targets */}
        <header
          className="no-print sticky top-0 z-20 flex min-h-[56px] items-center justify-between border-b md:hidden"
          style={{
            background: 'var(--sidebar-bg)',
            borderColor: 'var(--border)',
            backdropFilter: 'blur(16px)',
            WebkitBackdropFilter: 'blur(16px)',
            paddingTop: 'env(safe-area-inset-top)',
            paddingLeft: 'max(1rem, env(safe-area-inset-left))',
            paddingRight: 'max(1rem, env(safe-area-inset-right))',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveView('overview')}
            className="min-h-[44px] flex items-center focus:outline-none"
          >
            <LifeOSLogo size={26} />
          </button>

          <div className="flex items-center gap-1">
            <AppearancePopover compact placement="bottom-right" />
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Search commands"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: 'var(--text-secondary)',
              }}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border px-2.5 text-[11px] font-medium"
              style={{
                background: 'var(--card)',
                borderColor: 'var(--border)',
                color: user ? 'var(--positive)' : 'var(--text-secondary)',
              }}
            >
              {user ? <Cloud className="h-3.5 w-3.5" /> : <CloudOff className="h-3.5 w-3.5" />}
              {user ? (syncStatus === 'syncing' ? 'Syncing' : 'Synced') : 'Local'}
            </button>
          </div>
        </header>

        {/* Active Page with Smooth Cross-Fade + Slide */}
        <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pb-[calc(76px+env(safe-area-inset-bottom))] pt-6 sm:px-6 md:px-8 md:pb-12 md:pt-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={`${currentItem.id}-${dataVersion}`}
              initial={motionMode === 'off' ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={motionMode === 'off' ? undefined : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            >
              {currentItem.id === 'money-manager' ? (
                <MoneyManagerView externalCommand={moneyCommand} />
              ) : currentItem.id === 'academic-tutor' ? (
                <AcademicTutorView />
              ) : currentItem.id === 'day-planner' ? (
                <DayPlannerView />
              ) : currentItem.id === 'self-productivity' ? (
                <SelfProductivityView />
              ) : currentItem.id === 'studio' ? (
                <Suspense
                  fallback={
                    <div className="space-y-4">
                      <div className="shimmer-skeleton h-20 rounded-2xl" />
                      <div className="shimmer-skeleton h-72 rounded-2xl" />
                    </div>
                  }
                >
                  <LazyStudio externalAction={studioAction} />
                </Suspense>
              ) : (
                <OverviewView
                  onNavigate={setActiveView}
                  onMoneyCommand={handleMoneyCommand}
                  onStudioAction={handleStudioAction}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Fixed Frosted Mobile Bottom Dock */}
      <MobileNav
        items={NAV_ITEMS}
        activeView={activeView}
        onSelectView={setActiveView}
      />

      {/* Global Ctrl+K Command Palette */}
      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={setActiveView}
        onMoneyCommand={handleMoneyCommand}
        onStudioAction={handleStudioAction}
        onOpenAuth={openAuthModal}
      />

      {/* Supabase Sign In / Sign Up Modal */}
      <AuthModal />
    </div>
  )
}

export default App
