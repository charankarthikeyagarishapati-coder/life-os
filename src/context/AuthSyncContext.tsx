import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { User } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'
import {
  hydrateOrMigrateAll,
  pushSlice,
} from '../services/cloudSyncService'
import { type SyncSlice, subscribeSyncDirty } from '../services/syncBus'
import {
  AuthSyncContext,
  type AuthActionResult,
  type SyncStatus,
} from './useAuthSync'

const OFFLINE_PREF_KEY = 'lifeos.auth.offlineMode.v1'

export function AuthSyncProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured)
  const [offlineMode, setOfflineMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem(OFFLINE_PREF_KEY) === 'true'
    } catch {
      return false
    }
  })
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local')
  const [syncMessage, setSyncMessage] = useState<string>(
    isSupabaseConfigured ? 'Local only' : 'Offline mode (no Supabase env)',
  )
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null)
  const [dataVersion, setDataVersion] = useState<number>(0)

  const pendingSlicesRef = useRef<Set<SyncSlice>>(new Set())
  const flushTimerRef = useRef<number | null>(null)
  const hydratedUserIdRef = useRef<string | null>(null)

  const flushPendingSlices = useCallback(async (userId: string) => {
    if (!supabase || pendingSlicesRef.current.size === 0) return
    const slices = Array.from(pendingSlicesRef.current)
    pendingSlicesRef.current.clear()

    setSyncStatus('syncing')
    setSyncMessage('Syncing changes...')
    try {
      for (const slice of slices) {
        await pushSlice(userId, slice)
      }
      const now = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
      setLastSyncedAt(now)
      setSyncStatus('synced')
      setSyncMessage(`Synced at ${now}`)
    } catch (error) {
      console.error('Supabase sync failed:', error)
      setSyncStatus('error')
      setSyncMessage('Sync paused — saved locally')
    }
  }, [])

  const runInitialHydration = useCallback(async (targetUser: User) => {
    if (!supabase) return
    setSyncStatus('syncing')
    setSyncMessage('Syncing with cloud...')
    try {
      const result = await hydrateOrMigrateAll(targetUser.id)
      const now = new Date().toLocaleTimeString([], {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
      setLastSyncedAt(now)
      setSyncStatus('synced')
      if (result.migratedTables > 0) {
        setSyncMessage(`Migrated local data · Synced ${now}`)
      } else {
        setSyncMessage(`Synced at ${now}`)
      }
      setDataVersion((v) => v + 1)
    } catch (error) {
      console.error('Initial Supabase hydrate/migrate failed:', error)
      setSyncStatus('error')
      setSyncMessage('Cloud table unavailable — run schema SQL')
    }
  }, [])

  // Bootstrap Supabase auth session and listener
  useEffect(() => {
    if (!supabase) return

    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      const sessionUser = data.session?.user ?? null
      setUser(sessionUser)
      setAuthLoading(false)

      if (sessionUser) {
        setOfflineMode(false)
        setAuthModalOpen(false)
        if (hydratedUserIdRef.current !== sessionUser.id) {
          hydratedUserIdRef.current = sessionUser.id
          void runInitialHydration(sessionUser)
        }
      } else {
        let skippedAuth = false
        try {
          skippedAuth = localStorage.getItem(OFFLINE_PREF_KEY) === 'true'
        } catch {
          skippedAuth = false
        }
        if (!skippedAuth) {
          setAuthModalOpen(true)
        }
      }
    })

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user ?? null
      setUser(nextUser)

      if (nextUser) {
        setOfflineMode(false)
        try {
          localStorage.removeItem(OFFLINE_PREF_KEY)
        } catch {
          // Ignore storage error
        }
        setAuthModalOpen(false)
        if (hydratedUserIdRef.current !== nextUser.id) {
          hydratedUserIdRef.current = nextUser.id
          void runInitialHydration(nextUser)
        }
      } else {
        hydratedUserIdRef.current = null
        setSyncStatus('local')
        setSyncMessage('Local only')
        setLastSyncedAt(null)
      }
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [runInitialHydration])

  // Subscribe to storage mutations and debounce cloud pushes
  useEffect(() => {
    const unsubscribe = subscribeSyncDirty((slice) => {
      if (!user || !supabase) return
      pendingSlicesRef.current.add(slice)
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current)
      }
      flushTimerRef.current = window.setTimeout(() => {
        flushTimerRef.current = null
        void flushPendingSlices(user.id)
      }, 600)
    })

    return () => {
      unsubscribe()
      if (flushTimerRef.current !== null) {
        window.clearTimeout(flushTimerRef.current)
      }
    }
  }, [user, flushPendingSlices])

  const openAuthModal = useCallback(() => setAuthModalOpen(true), [])
  const closeAuthModal = useCallback(() => setAuthModalOpen(false), [])

  const continueOffline = useCallback(() => {
    setOfflineMode(true)
    try {
      localStorage.setItem(OFFLINE_PREF_KEY, 'true')
    } catch {
      // Ignore storage error
    }
    setSyncStatus('local')
    setSyncMessage('Local only')
    setAuthModalOpen(false)
  }, [])

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          message:
            'Supabase env vars missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.',
        }
      }
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })
      if (error) {
        return { ok: false, message: error.message }
      }
      return { ok: true }
    },
    [],
  )

  const signUp = useCallback(
    async (email: string, password: string): Promise<AuthActionResult> => {
      if (!supabase) {
        return {
          ok: false,
          message:
            'Supabase env vars missing. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.',
        }
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      })
      if (error) {
        return { ok: false, message: error.message }
      }
      if (!data.session) {
        return {
          ok: true,
          needsEmailConfirmation: true,
          message:
            'Account created! Check your email inbox to confirm, then sign in.',
        }
      }
      return { ok: true }
    },
    [],
  )

  const signOut = useCallback(async () => {
    if (supabase) {
      await supabase.auth.signOut()
    }
    hydratedUserIdRef.current = null
    setUser(null)
    setSyncStatus('local')
    setSyncMessage('Local only')
    setLastSyncedAt(null)
  }, [])

  const triggerManualSync = useCallback(async () => {
    if (!user || !supabase) return
    await flushPendingSlices(user.id)
    await runInitialHydration(user)
  }, [user, flushPendingSlices, runInitialHydration])

  return (
    <AuthSyncContext.Provider
      value={{
        isConfigured: isSupabaseConfigured,
        user,
        authLoading,
        offlineMode,
        syncStatus,
        syncMessage,
        lastSyncedAt,
        dataVersion,
        authModalOpen,
        openAuthModal,
        closeAuthModal,
        continueOffline,
        signIn,
        signUp,
        signOut,
        triggerManualSync,
      }}
    >
      {children}
    </AuthSyncContext.Provider>
  )
}
