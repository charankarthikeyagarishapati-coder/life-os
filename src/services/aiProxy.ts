import { getSupabaseAuthHeader } from '../lib/authHeaders'

const DEFAULT_MODEL = 'gemini-3.8-flash'
const TIMEOUT_MS = 20_000

function getDevApiKey(): string {
  if (!import.meta.env.DEV) return ''
  return String(import.meta.env.VITE_GEMINI_API_KEY ?? '').trim()
}

function getModel(): string {
  const configured = String(import.meta.env.VITE_GEMINI_MODEL ?? '').trim()
  return configured || DEFAULT_MODEL
}

export function isAiProxyAvailable(): boolean {
  if (import.meta.env.PROD) return true
  const key = getDevApiKey()
  return Boolean(key && key !== 'your_key_here')
}

/**
 * Calls Gemini via `/api/gemini` in PROD (no bundled key) or directly with
 * `x-goog-api-key` in DEV (`npm.cmd run dev`). Includes a 20s AbortController timeout.
 */
export async function callGeminiText(
  prompt: string,
  options?: { json?: boolean; temperature?: number; systemInstruction?: string },
): Promise<string> {
  if (!isAiProxyAvailable()) {
    throw new Error('VITE_GEMINI_API_KEY is not configured.')
  }

  const model = getModel()
  const contents = [{ role: 'user', parts: [{ text: prompt }] }]
  const generationConfig: Record<string, unknown> = {
    temperature: options?.temperature ?? 0.25,
    ...(options?.json ? { responseMimeType: 'application/json' } : {}),
  }
  const systemInstruction = options?.systemInstruction
    ? { parts: [{ text: options.systemInstruction }] }
    : undefined

  const controller = new AbortController()
  const timerId = window.setTimeout(() => controller.abort(), TIMEOUT_MS)

  try {
    let response: Response
    if (import.meta.env.PROD) {
      const authHeaders = await getSupabaseAuthHeader()
      response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders },
        body: JSON.stringify({
          model,
          contents,
          systemInstruction,
          generationConfig,
        }),
        signal: controller.signal,
      })
    } else {
      const apiKey = getDevApiKey()
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent`
      const directBody: Record<string, unknown> = {
        contents,
        generationConfig,
      }
      if (systemInstruction) directBody.systemInstruction = systemInstruction
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(directBody),
        signal: controller.signal,
      })
    }

    if (!response.ok) {
      const raw = await response.text()
      throw new Error(`Gemini HTTP ${response.status}: ${raw.slice(0, 160)}`)
    }

    const data = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? '')
      .join('')
      .trim()

    if (!text) {
      throw new Error('Empty response from Gemini.')
    }
    return text
  } finally {
    window.clearTimeout(timerId)
  }
}

export function stripMarkdownJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}
