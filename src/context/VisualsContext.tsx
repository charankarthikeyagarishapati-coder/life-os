import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  VisualsContext,
  type MotionMode,
  type ResolvedTheme,
  type ThemePreference,
} from './useVisuals'

const THEME_KEY = 'lifeos.theme.v1'
const MOTION_KEY = 'lifeos.motion.v1'
const LEGACY_3D_KEY = 'lifeos.visuals.3d.v1'

function detectWebGLSupport(): boolean {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    const gl =
      canvas.getContext('webgl2') ||
      canvas.getContext('webgl') ||
      canvas.getContext('experimental-webgl')
    return Boolean(gl)
  } catch {
    return false
  }
}

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined' || !window.matchMedia) return 'dark'
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function getPrefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function VisualsProvider({ children }: { children: ReactNode }) {
  const [webglSupported] = useState<boolean>(() => detectWebGLSupport())
  const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme())
  const [reducedMotion, setReducedMotion] = useState<boolean>(() => getPrefersReducedMotion())

  const [themePreference, setThemePrefState] = useState<ThemePreference>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY)
      if (saved === 'dark' || saved === 'light' || saved === 'system') return saved
    } catch {
      // Ignore storage errors
    }
    return 'dark'
  })

  const [motionMode, setMotionModeState] = useState<MotionMode>(() => {
    try {
      const saved = localStorage.getItem(MOTION_KEY)
      if (saved === 'full' || saved === 'subtle' || saved === 'off') return saved
      const legacy = localStorage.getItem(LEGACY_3D_KEY)
      if (legacy === 'false') return 'off'
    } catch {
      // Ignore storage errors
    }
    if (getPrefersReducedMotion()) return 'off'
    if (typeof window !== 'undefined') {
      const isMobile =
        window.innerWidth < 768 ||
        Boolean(window.matchMedia?.('(pointer: coarse)').matches)
      if (isMobile) {
        const nav = navigator as Navigator & { deviceMemory?: number }
        const lowMemory =
          typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4
        const lowCores =
          typeof nav.hardwareConcurrency === 'number' &&
          nav.hardwareConcurrency <= 4
        if (lowMemory || lowCores) return 'off'
        return 'subtle'
      }
    }
    return 'full'
  })

  const resolvedTheme: ResolvedTheme =
    themePreference === 'system' ? systemTheme : themePreference

  // Listen to OS theme & reduced-motion changes
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const themeMq = window.matchMedia('(prefers-color-scheme: light)')
    const motionMq = window.matchMedia('(prefers-reduced-motion: reduce)')

    const onTheme = (e: MediaQueryListEvent) => setSystemTheme(e.matches ? 'light' : 'dark')
    const onMotion = (e: MediaQueryListEvent) => setReducedMotion(e.matches)

    themeMq.addEventListener('change', onTheme)
    motionMq.addEventListener('change', onMotion)
    return () => {
      themeMq.removeEventListener('change', onTheme)
      motionMq.removeEventListener('change', onMotion)
    }
  }, [])

  // Apply data-theme, html.dark class, and dynamic <meta name="theme-color">
  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = resolvedTheme
    root.classList.toggle('dark', resolvedTheme === 'dark')

    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', resolvedTheme === 'dark' ? '#07090F' : '#F6F7FB')
    }
    try {
      localStorage.setItem(THEME_KEY, themePreference)
    } catch {
      // Ignore storage errors
    }
  }, [resolvedTheme, themePreference])

  useEffect(() => {
    try {
      localStorage.setItem(MOTION_KEY, motionMode)
      localStorage.setItem(LEGACY_3D_KEY, String(motionMode !== 'off'))
    } catch {
      // Ignore storage errors
    }
  }, [motionMode])

  const effectiveMotion: MotionMode = reducedMotion ? 'off' : motionMode
  const enabled3D = effectiveMotion !== 'off'
  const use3D = enabled3D && webglSupported

  const setThemePreference = useCallback((next: ThemePreference) => {
    setThemePrefState(next)
  }, [])

  const toggleTheme = useCallback(() => {
    setThemePrefState((prev) => {
      const active = prev === 'system' ? getSystemTheme() : prev
      return active === 'dark' ? 'light' : 'dark'
    })
  }, [])

  const setMotionMode = useCallback((next: MotionMode) => {
    setMotionModeState(next)
  }, [])

  const cycleMotionMode = useCallback(() => {
    setMotionModeState((prev) =>
      prev === 'full' ? 'subtle' : prev === 'subtle' ? 'off' : 'full',
    )
  }, [])

  const setEnabled3D = useCallback((next: boolean) => {
    setMotionModeState(next ? 'full' : 'off')
  }, [])

  const toggle3D = useCallback(() => {
    setMotionModeState((prev) => (prev === 'off' ? 'full' : 'off'))
  }, [])

  return (
    <VisualsContext.Provider
      value={{
        webglSupported,
        enabled3D,
        use3D,
        themePreference,
        resolvedTheme,
        motionMode: effectiveMotion,
        reducedMotion,
        setThemePreference,
        toggleTheme,
        setMotionMode,
        cycleMotionMode,
        setEnabled3D,
        toggle3D,
      }}
    >
      {children}
    </VisualsContext.Provider>
  )
}
