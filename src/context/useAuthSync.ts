import { createContext, useContext } from 'react'
import type { User } from '@supabase/supabase-js'

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error'

export interface AuthActionResult {
  ok: boolean
  message?: string
  needsEmailConfirmation?: boolean
}

export interface AuthSyncContextValue {
  isConfigured: boolean
  user: User | null
  authLoading: boolean
  offlineMode: boolean
  syncStatus: SyncStatus
  syncMessage: string
  lastSyncedAt: string | null
  dataVersion: number
  authModalOpen: boolean
  openAuthModal: () => void
  closeAuthModal: () => void
  continueOffline: () => void
  signIn: (email: string, password: string) => Promise<AuthActionResult>
  signUp: (email: string, password: string) => Promise<AuthActionResult>
  signOut: () => Promise<void>
  triggerManualSync: () => Promise<void>
}

export const AuthSyncContext = createContext<AuthSyncContextValue | null>(null)

export function useAuthSync(): AuthSyncContextValue {
  const ctx = useContext(AuthSyncContext)
  if (!ctx) {
    throw new Error('useAuthSync must be used within an AuthSyncProvider')
  }
  return ctx
}
