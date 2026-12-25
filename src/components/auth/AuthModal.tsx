import { useState } from 'react'
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  Loader2,
  Lock,
  Mail,
  X,
} from 'lucide-react'
import { useAuthSync } from '../../context/useAuthSync'

type AuthMode = 'signin' | 'signup'

export function AuthModal() {
  const {
    isConfigured,
    authModalOpen,
    closeAuthModal,
    continueOffline,
    signIn,
    signUp,
  } = useAuthSync()

  const [mode, setMode] = useState<AuthMode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (!authModalOpen) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)

    if (!email.trim() || !password) {
      setError('Enter both your email address and password.')
      return
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }

    setSubmitting(true)
    try {
      const result =
        mode === 'signin'
          ? await signIn(email, password)
          : await signUp(email, password)

      if (!result.ok) {
        setError(result.message ?? 'Authentication failed. Please try again.')
      } else if (result.needsEmailConfirmation) {
        setNotice(
          result.message ??
            'Account created! Check your inbox to confirm your email.',
        )
        setMode('signin')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="LifeOS Cloud Sync Authentication"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 p-4 backdrop-blur-md"
    >
      <div className="relative w-full max-w-md overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/60">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-emerald-400 via-cyan-400 to-emerald-400"
        />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-6 py-5">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-400 text-slate-950 shadow-lg shadow-emerald-500/20">
              <Cloud className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-white">
                LifeOS Cloud Sync
              </h2>
              <p className="text-xs text-slate-300">
                Sign in to sync across devices via Supabase
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign in dialog"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          {!isConfigured ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 text-xs leading-relaxed text-amber-100">
                <p className="font-bold text-amber-200">
                  Supabase isn&rsquo;t configured yet
                </p>
                <p className="mt-1">
                  Add <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-cyan-200">VITE_SUPABASE_URL</code> and{' '}
                  <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-cyan-200">VITE_SUPABASE_PUBLISHABLE_KEY</code>{' '}
                  to your <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-cyan-200">.env</code> file, run{' '}
                  <code className="rounded bg-slate-950 px-1 py-0.5 font-mono text-cyan-200">supabase_schema.sql</code>{' '}
                  in the Supabase SQL Editor, then restart the dev server.
                </p>
              </div>

              <button
                type="button"
                onClick={continueOffline}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-400 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-300"
              >
                <CloudOff className="h-4 w-4" />
                Continue Offline (Local Only)
              </button>
            </div>
          ) : (
            <>
              {/* Mode Switch */}
              <div className="grid grid-cols-2 rounded-xl border border-slate-700 bg-slate-950 p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin')
                    setError(null)
                    setNotice(null)
                  }}
                  className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                    mode === 'signin'
                      ? 'bg-emerald-400 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup')
                    setError(null)
                    setNotice(null)
                  }}
                  className={`rounded-lg py-2 text-xs font-bold transition-colors ${
                    mode === 'signup'
                      ? 'bg-cyan-400 text-slate-950'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Sign Up
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-200">
                    Email Address
                  </span>
                  <div className="relative">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="email"
                      autoComplete="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-600 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25"
                    />
                  </div>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs font-semibold text-slate-200">
                    Password
                  </span>
                  <div className="relative">
                    <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="password"
                      autoComplete={
                        mode === 'signin' ? 'current-password' : 'new-password'
                      }
                      required
                      minLength={mode === 'signup' ? 6 : undefined}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'signup'
                          ? 'At least 6 characters'
                          : 'Enter your password'
                      }
                      className="w-full rounded-xl border border-slate-600 bg-slate-950 py-2.5 pl-10 pr-3 text-sm text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/25"
                    />
                  </div>
                </label>

                {error && (
                  <p className="rounded-lg border border-red-400/40 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200">
                    {error}
                  </p>
                )}

                {notice && (
                  <p className="flex items-start gap-2 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-100">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                    <span>{notice}</span>
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className={`inline-flex w-full items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold text-slate-950 transition-colors disabled:opacity-60 ${
                    mode === 'signin'
                      ? 'bg-emerald-400 hover:bg-emerald-300'
                      : 'bg-cyan-400 hover:bg-cyan-300'
                  }`}
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {mode === 'signin'
                    ? 'Sign In & Sync Data'
                    : 'Create Free Account'}
                </button>
              </form>

              <p className="text-center text-[11px] leading-relaxed text-slate-300">
                Existing localStorage data auto-migrates safely on your first
                sign-in — nothing is lost.
              </p>

              <div className="border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={continueOffline}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-600 bg-slate-950 py-2 text-xs font-bold text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800"
                >
                  <CloudOff className="h-3.5 w-3.5" />
                  Continue Offline (Local Only)
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
