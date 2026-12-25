import { createContext, useContext } from 'react'

export type ThemePreference = 'dark' | 'light' | 'system'
export type ResolvedTheme = 'dark' | 'light'
export type MotionMode = 'full' | 'subtle' | 'off'

export interface VisualsContextValue {
  webglSupported: boolean
  enabled3D: boolean
  /** True only when motionMode !== 'off', reduced-motion is false, and WebGL is available. */
  use3D: boolean
  themePreference: ThemePreference
  resolvedTheme: ResolvedTheme
  motionMode: MotionMode
  reducedMotion: boolean
  setThemePreference: (theme: ThemePreference) => void
  toggleTheme: () => void
  setMotionMode: (mode: MotionMode) => void
  cycleMotionMode: () => void
  setEnabled3D: (enabled: boolean) => void
  toggle3D: () => void
}

export const VisualsContext = createContext<VisualsContextValue | null>(null)

export function useVisuals(): VisualsContextValue {
  const ctx = useContext(VisualsContext)
  if (!ctx) {
    throw new Error('useVisuals must be used within VisualsProvider')
  }
  return ctx
}
