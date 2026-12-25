interface GeminiProxyPayload {
  model?: unknown
  mode?: unknown
  contents?: unknown
  systemInstruction?: unknown
  generationConfig?: unknown
}

const DEFAULT_MODEL = 'gemini-3.8-flash'
const MAX_BODY_CHARS = 4_200_000 // ~4 MB safe guard before Vercel's ~4.5 MB ceiling

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export async function POST(request: Request): Promise<Response> {
  const apiKey = (process.env.GEMINI_API_KEY ?? '').trim()
  if (!apiKey) {
    return jsonResponse(
      { error: 'GEMINI_API_KEY is not configured on the server.' },
      500,
    )
  }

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
          'Media payload exceeds the 4 MB serverless limit. Use Transcript + Vision mode or record a shorter segment.',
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
      { error: 'Missing required non-empty "contents" array in request body.' },
      400,
    )
  }

  const defaultModel = (process.env.GEMINI_MODEL ?? '').trim() || DEFAULT_MODEL
  const requestedModel =
    typeof payload.model === 'string' ? payload.model.trim() : ''
  const targetModel = requestedModel || defaultModel

  // Restrict model names to safe characters before interpolating into URL
  if (!/^[a-zA-Z0-9._-]+$/.test(targetModel)) {
    return jsonResponse({ error: 'Invalid Gemini model name.' }, 400)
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
        { error: 'Upstream Gemini API returned a non-JSON response.' },
        502,
      )
    }

    if (!upstream.ok) {
      return jsonResponse(
        {
          error: 'Upstream Gemini API request failed.',
          status: upstream.status,
          details: data,
        },
        upstream.status >= 400 && upstream.status < 600
          ? upstream.status
          : 502,
      )
    }

    return jsonResponse(data, 200)
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to reach Gemini API.'
    return jsonResponse({ error: message }, 500)
  }
}
