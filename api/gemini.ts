interface GeminiProxyPayload {
  model?: unknown
  mode?: unknown
  contents?: unknown
  systemInstruction?: unknown
  generationConfig?: unknown
}

const DEFAULT_MODEL = 'gemini-3.8-flash'
const MAX_BODY_CHARS = 4_200_000 // Stay safely under Vercel's ~4.5 MB serverless cap

const ALLOWED_MODELS = new Set<string>([
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-flash-lite',
])

const ALLOWED_MODES = new Set<string>([
  'studio_note_enhance',
  'studio_vlog_analyze',
  'studio_comm_coach',
  'studio_roleplay_turn',
])

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...(extraHeaders ?? {}),
    },
  })
}

function methodNotAllowed(): Response {
  return jsonResponse({ error: 'Method not allowed. Use POST.' }, 405, {
    Allow: 'POST',
  })
}

export async function GET(): Promise<Response> {
  return methodNotAllowed()
}
export async function PUT(): Promise<Response> {
  return methodNotAllowed()
}
export async function PATCH(): Promise<Response> {
  return methodNotAllowed()
}
export async function DELETE(): Promise<Response> {
  return methodNotAllowed()
}
export async function OPTIONS(): Promise<Response> {
  return methodNotAllowed()
}

async function verifySupabaseBearerToken(
  authHeader: string | null,
): Promise<{ ok: true } | { ok: false; status: number; message: string }> {
  const supabaseUrl = (
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    ''
  )
    .trim()
    .replace(/\/+$/, '')
  const supabaseKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ??
    ''
  ).trim()

  if (!supabaseUrl || !supabaseKey) {
    return {
      ok: false,
      status: 500,
      message: 'Server authentication service is not configured.',
    }
  }

  if (!authHeader || !/^Bearer\s+\S+$/i.test(authHeader.trim())) {
    return {
      ok: false,
      status: 401,
      message: 'Authentication required. Please sign in to use live AI.',
    }
  }

  const token = authHeader.trim().replace(/^Bearer\s+/i, '')
  let normalizedOrigin: string
  try {
    normalizedOrigin = new URL(supabaseUrl).origin
  } catch {
    return {
      ok: false,
      status: 500,
      message: 'Server authentication configuration is invalid.',
    }
  }

  try {
    const res = await fetch(`${normalizedOrigin}/auth/v1/user`, {
      method: 'GET',
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${token}`,
      },
    })
    if (!res.ok) {
      return {
        ok: false,
        status: 401,
        message: 'Invalid or expired session. Please sign in again.',
      }
    }
    return { ok: true }
  } catch {
    return {
      ok: false,
      status: 502,
      message: 'Unable to verify session right now. Please try again.',
    }
  }
}

export async function POST(request: Request): Promise<Response> {
  if (request.method !== 'POST') {
    return methodNotAllowed()
  }

  // 1. Verify active Supabase user session before touching Gemini quota
  const auth = await verifySupabaseBearerToken(request.headers.get('authorization'))
  if (!auth.ok) {
    return jsonResponse({ error: auth.message }, auth.status)
  }

  // 2. Ensure server-side Gemini key is present (never leak env names or values)
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim()
  if (!apiKey) {
    return jsonResponse({ error: 'AI service is not configured on the server.' }, 500)
  }

  // 3. Enforce body size ceiling safely below Vercel's ~4.5 MB limit
  let rawBodyText: string
  try {
    rawBodyText = await request.text()
  } catch {
    return jsonResponse({ error: 'Failed to read request body.' }, 400)
  }

  if (rawBodyText.length > MAX_BODY_CHARS) {
    return jsonResponse(
      {
        error:
          'Media payload exceeds the safe 4 MB limit. Use Transcript + Vision mode or record a shorter clip.',
      },
      413,
    )
  }

  let payload: GeminiProxyPayload
  try {
    payload = JSON.parse(rawBodyText) as GeminiProxyPayload
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400)
  }

  if (!Array.isArray(payload.contents) || payload.contents.length === 0) {
    return jsonResponse(
      { error: 'Missing required non-empty "contents" array.' },
      400,
    )
  }

  // 4. Validate optional Studio mode against allowlist
  if (payload.mode !== undefined) {
    if (typeof payload.mode !== 'string' || !ALLOWED_MODES.has(payload.mode)) {
      return jsonResponse({ error: 'Unsupported AI mode requested.' }, 400)
    }
  }

  // 5. Enforce strict Gemini model allowlist
  const envModel = (process.env.GEMINI_MODEL ?? '').trim()
  const allowedModels = new Set(ALLOWED_MODELS)
  if (envModel && /^[a-zA-Z0-9._-]+$/.test(envModel)) {
    allowedModels.add(envModel)
  }

  const defaultModel = envModel || DEFAULT_MODEL
  const requestedModel =
    typeof payload.model === 'string' ? payload.model.trim() : ''
  const targetModel = requestedModel || defaultModel

  if (!allowedModels.has(targetModel)) {
    return jsonResponse({ error: 'Requested Gemini model is not allowed.' }, 400)
  }

  const upstreamBody: Record<string, unknown> = {
    contents: payload.contents,
  }
  if (payload.systemInstruction !== undefined) {
    upstreamBody.systemInstruction = payload.systemInstruction
  }
  if (payload.generationConfig !== undefined) {
    upstreamBody.generationConfig = payload.generationConfig
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    targetModel,
  )}:generateContent`

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      body: JSON.stringify(upstreamBody),
    })

    const rawText = await upstream.text()
    let data: unknown
    try {
      data = rawText ? JSON.parse(rawText) : {}
    } catch {
      return jsonResponse(
        { error: 'Upstream AI service returned an invalid response.' },
        502,
      )
    }

    if (!upstream.ok) {
      if (upstream.status === 429) {
        return jsonResponse(
          { error: 'AI rate limit reached. Please wait a moment and retry.' },
          429,
        )
      }
      if (upstream.status === 400) {
        return jsonResponse(
          { error: 'AI request was rejected due to invalid input format.' },
          400,
        )
      }
      if (upstream.status === 401 || upstream.status === 403) {
        return jsonResponse(
          { error: 'Server AI credentials were rejected upstream.' },
          502,
        )
      }
      return jsonResponse(
        { error: 'Upstream AI request failed. Please try again.' },
        upstream.status >= 500 && upstream.status < 600 ? upstream.status : 502,
      )
    }

    return jsonResponse(data, 200)
  } catch {
    return jsonResponse(
      { error: 'Unable to reach AI service. Please try again.' },
      502,
    )
  }
}
