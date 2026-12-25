import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const rawConfiguredUrl = String(import.meta.env.VITE_SUPABASE_URL ?? '')
  .trim()
  .replace(/^['"]|['"]$/g, '')

const supabasePublishableKey = String(
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '',
)
  .trim()
  .replace(/^['"]|['"]$/g, '')

function getBrowserProxyUrl(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return `${window.location.origin}/supabase`
  }
  try {
    return rawConfiguredUrl ? new URL(rawConfiguredUrl).origin : ''
  } catch {
    return rawConfiguredUrl.replace(/\/+$/, '')
  }
}

export const supabaseBaseUrl: string = getBrowserProxyUrl()

export const isSupabaseConfigured: boolean = Boolean(
  rawConfiguredUrl &&
    supabasePublishableKey &&
    !rawConfiguredUrl.includes('your-project-ref') &&
    supabasePublishableKey !== 'your_publishable_key_here',
)

const globalForSupabase = globalThis as typeof globalThis & {
  __lifeosSupabase?: SupabaseClient
}

/**
 * Shared HMR-safe Supabase browser singleton.
 * Routes all HTTPS Auth/REST calls through same-origin `/supabase` proxy so
 * browsers never fail due to ISP DNS blocks on `*.supabase.co`.
 */
export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? (globalForSupabase.__lifeosSupabase ??
      (globalForSupabase.__lifeosSupabase = createClient(
        supabaseBaseUrl,
        supabasePublishableKey,
        {
          auth: {
            storageKey: 'lifeos-auth-token',
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: true,
          },
        },
      )))
  : null

export interface SupabaseHealthResult {
  ok: boolean
  status?: number
  url: string
  error?: string
}

/**
 * Verifies connectivity through the same-origin `/supabase/auth/v1/health` proxy.
 */
export async function checkSupabaseHealth(): Promise<SupabaseHealthResult> {
  const url = `${supabaseBaseUrl}/auth/v1/health`
  if (!isSupabaseConfigured || !supabaseBaseUrl) {
    return {
      ok: false,
      url,
      error: 'Supabase environment variables are not configured.',
    }
  }
  try {
    const res = await fetch(url, {
      method: 'GET',
      headers: { apikey: supabasePublishableKey },
    })
    return {
      ok: res.ok,
      status: res.status,
      url,
      ...(res.ok ? {} : { error: `HTTP ${res.status}` }),
    }
  } catch (err) {
    return {
      ok: false,
      url,
      error: err instanceof Error ? err.message : 'Network error',
    }
  }
}
