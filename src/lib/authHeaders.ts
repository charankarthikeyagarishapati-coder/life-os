import { supabase } from './supabase'

/**
 * Returns an `Authorization: Bearer <access_token>` header from the active
 * Supabase session so production calls to `/api/gemini` pass server-side auth.
 */
export async function getSupabaseAuthHeader(): Promise<Record<string, string>> {
  if (!supabase) return {}
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return {}
    return { Authorization: `Bearer ${token}` }
  } catch {
    return {}
  }
}
