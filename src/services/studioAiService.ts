import { getSupabaseAuthHeader } from '../lib/authHeaders'
import type {
  CommFeedback,
  StudioAiMode,
  StudioAnalysisPayloadMode,
  VlogAnalysis,
} from '../types/studio'
import {
  analyzeFillersAndPace,
  extractActionItemsSafe,
  validateStudioJson,
} from '../utils/studioHelpers'

const DEFAULT_MODEL =
  (import.meta.env.VITE_GEMINI_MODEL as string | undefined)?.trim() ||
  'gemini-3.8-flash'
const REQUEST_TIMEOUT_MS = 45_000

interface GeminiPart {
  text?: string
  inlineData?: { mimeType: string; data: string }
}

interface StudioGeminiCallResult {
  rawText: string
  usedLiveAI: boolean
  errorStatus?: number
  errorMessage?: string
}

async function callStudioGemini(
  mode: StudioAiMode,
  systemInstruction: string,
  parts: GeminiPart[],
  maxOutputTokens = 1400,
): Promise<StudioGeminiCallResult> {
  const isProd = import.meta.env.PROD
  const devKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim()

  if (!isProd && !devKey) {
    return { rawText: '', usedLiveAI: false }
  }

  const body = {
    model: DEFAULT_MODEL,
    mode,
    systemInstruction: { parts: [{ text: systemInstruction }] },
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.35,
      maxOutputTokens,
      thinkingConfig: { thinkingLevel: 'LOW' },
    },
  }

  const controller = new AbortController()
  const timer = window.setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const endpoint = isProd
      ? '/api/gemini'
      : `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(DEFAULT_MODEL)}:generateContent`

    const headers: Record<string, string> = { 'Content-Type': 'application/json' }
    if (isProd) {
      Object.assign(headers, await getSupabaseAuthHeader())
    } else if (devKey) {
      headers['x-goog-api-key'] = devKey
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    })

    if (!res.ok) {
      const errText = await res.text().catch(() => '')
      const shortErr = errText.slice(0, 180)
      return {
        rawText: '',
        usedLiveAI: false,
        errorStatus: res.status,
        errorMessage: `HTTP ${res.status}: ${shortErr || res.statusText}`,
      }
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
    }
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text ?? ''
    return { rawText: text, usedLiveAI: Boolean(text) }
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.name === 'AbortError'
          ? 'Request timed out (45s).'
          : err.message
        : 'Network error reaching Gemini.'
    return { rawText: '', usedLiveAI: false, errorMessage: msg }
  } finally {
    window.clearTimeout(timer)
  }
}

export interface NoteEnhanceResult {
  polishedContent: string
  actionItems: string[]
  usedLiveAI: boolean
  errorMessage?: string
}

export async function enhanceSmartNote(content: string): Promise<NoteEnhanceResult> {
  const system = `You clean rambling personal journal thoughts into crisp structured bullets, extract concrete action items, and polish into natural everyday English. Return ONLY JSON: { "polishedContent": string, "actionItems": string[] }.`
  const res = await callStudioGemini('studio_note_enhance', system, [{ text: content }], 800)

  if (!res.usedLiveAI) {
    // Graceful local fallback
    const lines = content
      .split(/[\n.!?]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    const polished = lines.map((l) => `• ${l.charAt(0).toUpperCase() + l.slice(1)}`).join('\n')
    const inferredActions = lines.filter((l) =>
      /\b(?:need to|should|will|tomorrow|finish|call|submit|revise|buy|fix|practice)\b/i.test(l),
    )
    return {
      polishedContent: polished || content,
      actionItems: inferredActions.slice(0, 5),
      usedLiveAI: false,
      errorMessage: res.errorMessage,
    }
  }

  const parsed = validateStudioJson(res.rawText, {
    polishedContent: content,
    actionItems: [] as string[],
  })
  return {
    polishedContent: String(parsed.polishedContent || content),
    actionItems: Array.isArray(parsed.actionItems)
      ? parsed.actionItems.map((x) => String(x)).filter(Boolean)
      : [],
    usedLiveAI: true,
  }
}

export async function analyzeDailyVlog(options: {
  title: string
  transcript: string
  durationSec: number
  keyframes: string[]
  audioBase64?: string
  audioMimeType?: string
  payloadMode: StudioAnalysisPayloadMode
  payloadBytes: number
}): Promise<{
  analysis: VlogAnalysis
  transcript: string
  usedLiveAI: boolean
  errorMessage?: string
}> {
  const parts: GeminiPart[] = [
    {
      text: `Analyze this daily vlog titled "${options.title}" (duration: ${options.durationSec}s).
Transcript (if empty, transcribe the attached audio):
${options.transcript || '(none provided)'}

Return ONLY JSON matching:
{
  "transcript": string,
  "executiveSummary": string,
  "moodArc": string,
  "wins": string[],
  "blockers": string[],
  "visualDeliveryCheck": { "lighting": string, "eyeContact": string, "framing": string, "posture": string, "energy": string },
  "timeline": [{ "timeSec": number, "timestamp": "MM:SS", "label": string, "summary": string }],
  "actionItems": string[]
}`,
    },
  ]

  for (const dataUrl of options.keyframes.slice(0, 8)) {
    const comma = dataUrl.indexOf(',')
    if (comma > 0) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: dataUrl.slice(comma + 1),
        },
      })
    }
  }

  if (options.audioBase64 && options.audioMimeType) {
    parts.push({
      inlineData: {
        mimeType: options.audioMimeType,
        data: options.audioBase64,
      },
    })
  }

  const res = await callStudioGemini(
    'studio_vlog_analyze',
    'You are a supportive personal vlog coach analyzing daily reflection videos for wins, blockers, visual presence cues, timeline chapters, and concrete next tasks.',
    parts,
    1800,
  )

  if (!res.usedLiveAI) {
    const safeDur = Math.max(1, options.durationSec)
    const fallbackTranscript = options.transcript.trim()
    return {
      transcript: fallbackTranscript,
      usedLiveAI: false,
      errorMessage: res.errorMessage,
      analysis: {
        executiveSummary: fallbackTranscript
          ? `Captured a ${safeDur}s daily vlog covering: "${fallbackTranscript.slice(0, 120)}${fallbackTranscript.length > 120 ? '…' : ''}"`
          : `Saved a ${safeDur}s video entry with ${options.keyframes.length} extracted keyframes. Add a transcript or Gemini API key for deep AI insights.`,
        moodArc: 'Steady → Reflective',
        wins: ['Showed up and recorded today’s reflection vlog consistently.'],
        blockers: fallbackTranscript ? [] : ['No transcript available yet — try Chrome live captions or paste summary.'],
        visualDeliveryCheck: {
          lighting: options.keyframes.length > 0 ? 'Frame captured — ensure soft front lighting' : 'No frames sampled',
          eyeContact: 'Look directly into the camera lens during key points',
          framing: 'Keep eyes near the upper third line',
          posture: 'Relaxed shoulders, steady head angle',
          energy: 'Maintain conversational pace (125–155 WPM)',
        },
        timeline: [
          {
            timeSec: 0,
            timestamp: '00:00',
            label: 'Opening',
            summary: 'Intro and context for today’s reflection.',
          },
          {
            timeSec: Math.round(safeDur / 2),
            timestamp: `00:${String(Math.min(59, Math.round(safeDur / 2))).padStart(2, '0')}`,
            label: 'Core Update',
            summary: 'Key wins, lessons, or thoughts shared.',
          },
        ],
        actionItems: [],
        payloadMode: options.payloadMode,
        payloadBytes: options.payloadBytes,
      },
    }
  }

  const parsed = validateStudioJson(res.rawText, {
    transcript: options.transcript,
    executiveSummary: 'Daily vlog analyzed.',
    moodArc: 'Balanced',
    wins: [] as string[],
    blockers: [] as string[],
    visualDeliveryCheck: {
      lighting: 'Good',
      eyeContact: 'Good',
      framing: 'Centered',
      posture: 'Relaxed',
      energy: 'Calm & clear',
    },
    timeline: [] as Array<{ timeSec?: number; timestamp?: string; label?: string; summary?: string }>,
    actionItems: [] as unknown[],
  })

  return {
    transcript: String(parsed.transcript || options.transcript),
    usedLiveAI: true,
    analysis: {
      executiveSummary: String(parsed.executiveSummary || ''),
      moodArc: String(parsed.moodArc || ''),
      wins: Array.isArray(parsed.wins) ? parsed.wins.map(String) : [],
      blockers: Array.isArray(parsed.blockers) ? parsed.blockers.map(String) : [],
      visualDeliveryCheck: {
        lighting: String(parsed.visualDeliveryCheck?.lighting ?? 'Not assessed'),
        eyeContact: String(parsed.visualDeliveryCheck?.eyeContact ?? 'Not assessed'),
        framing: String(parsed.visualDeliveryCheck?.framing ?? 'Not assessed'),
        posture: String(parsed.visualDeliveryCheck?.posture ?? 'Not assessed'),
        energy: String(parsed.visualDeliveryCheck?.energy ?? 'Not assessed'),
      },
      timeline: Array.isArray(parsed.timeline)
        ? parsed.timeline.map((ch, idx) => ({
            timeSec: Math.max(0, Number(ch.timeSec ?? idx * 15) || 0),
            timestamp: String(ch.timestamp || '00:00'),
            label: String(ch.label || `Moment ${idx + 1}`),
            summary: String(ch.summary || ''),
          }))
        : [],
      actionItems: extractActionItemsSafe(parsed.actionItems),
      payloadMode: options.payloadMode,
      payloadBytes: options.payloadBytes,
    },
  }
}

export async function coachCommunication(options: {
  topic: string
  transcript: string
  durationSec: number
  teluguTips: boolean
  audioBase64?: string
  audioMimeType?: string
  payloadMode: StudioAnalysisPayloadMode
  payloadBytes: number
}): Promise<{
  transcript: string
  feedback: CommFeedback
  dimensions: {
    clarity: number
    grammar: number
    fluency: number
    vocabulary: number
    presence: number
    structure: number
  }
  usedLiveAI: boolean
  errorMessage?: string
}> {
  const localStats = analyzeFillersAndPace(options.transcript, options.durationSec)
  const teluguInstruction = options.teluguTips
    ? 'For each upgrade item, include a brief, natural Romanized Telugu context hint in "teluguTip".'
    : 'Leave "teluguTip" empty.'

  const parts: GeminiPart[] = [
    {
      text: `Topic: "${options.topic}" | Duration: ${options.durationSec}s
Measured fillers: ${localStats.fillerCount} | Measured WPM: ${localStats.wpm}
Transcript:
${options.transcript || '(transcribe attached audio)'}

${teluguInstruction}

Return ONLY JSON:
{
  "transcript": string,
  "summary": string,
  "strengths": string[],
  "topFix": string,
  "dimensions": { "clarity": 0-100, "grammar": 0-100, "fluency": 0-100, "vocabulary": 0-100, "presence": 0-100, "structure": 0-100 },
  "upgrades": [{ "youSaid": string, "naturalEveryday": string, "proReady": string, "why": string, "teluguTip": string }],
  "roleplayFollowUp": string
}`,
    },
  ]

  if (options.audioBase64 && options.audioMimeType) {
    parts.push({
      inlineData: { mimeType: options.audioMimeType, data: options.audioBase64 },
    })
  }

  const res = await callStudioGemini(
    'studio_comm_coach',
    'You are a warm, sharp English communication coach helping an Indian student/builder speak naturally and confidently (never stiff textbook English).',
    parts,
    1800,
  )

  if (!res.usedLiveAI) {
    const fillerPenalty = Math.min(30, localStats.fillerCount * 5)
    const paceScore =
      localStats.wpm === 0
        ? 72
        : localStats.wpm >= 120 && localStats.wpm <= 160
          ? 88
          : Math.max(55, 84 - Math.round(Math.abs(localStats.wpm - 140) * 0.4))
    const fallbackUpgrades = options.transcript
      ? [
          {
            id: 'up-local-1',
            youSaid:
              options.transcript.split(/[.!?]+/)[0]?.trim() ||
              options.transcript.slice(0, 80),
            naturalEveryday:
              'Here is the clearest way to say that in relaxed everyday English without extra filler words.',
            proReady:
              'Start directly with your main point, then back it up with one crisp reason and example.',
            why: 'Opening with your point immediately boosts clarity and listener confidence.',
            teluguTip: options.teluguTips
              ? 'First direct ga main point cheppi, tarvata reason & example iste speech strong ga untundi.'
              : undefined,
          },
        ]
      : []

    return {
      transcript: options.transcript,
      usedLiveAI: false,
      errorMessage: res.errorMessage,
      dimensions: {
        clarity: Math.max(45, 80 - Math.round(fillerPenalty / 2)),
        grammar: 76,
        fluency: Math.max(45, paceScore - Math.round(fillerPenalty / 2)),
        vocabulary: Math.max(50, 80 - Math.round(localStats.vagueWordRatio)),
        presence: 78,
        structure: localStats.wordCount >= 25 ? 74 : 64,
      },
      feedback: {
        summary: `Spoke ${localStats.wordCount} words (${localStats.wpm} WPM) with ${localStats.fillerCount} filler word${localStats.fillerCount === 1 ? '' : 's'}.`,
        strengths: [
          localStats.fillerCount <= 2
            ? 'Clean filler control — smooth delivery.'
            : 'Good willingness to express ideas clearly.',
        ],
        topFix:
          localStats.fillerCount > 2
            ? `Trim filler words (${Object.keys(localStats.fillerCountsByWord).slice(0, 3).join(', ')}). Pause silently instead.`
            : 'Swap vague words like "very good" for concrete nouns and verbs.',
        upgrades: fallbackUpgrades,
        roleplayFollowUp:
          'Nice point! If someone pushed back with the opposite view in 20 seconds, how would you respond?',
        payloadMode: options.payloadMode,
        payloadBytes: options.payloadBytes,
      },
    }
  }

  const parsed = validateStudioJson(res.rawText, {
    transcript: options.transcript,
    summary: 'Communication analysis complete.',
    strengths: [] as string[],
    topFix: 'Keep practicing concise openings.',
    dimensions: {
      clarity: 75,
      grammar: 75,
      fluency: 75,
      vocabulary: 75,
      presence: 75,
      structure: 75,
    },
    upgrades: [] as Array<{
      youSaid?: string
      naturalEveryday?: string
      proReady?: string
      why?: string
      teluguTip?: string
    }>,
    roleplayFollowUp: 'Can you expand on your best example in one sentence?',
  })

  return {
    transcript: String(parsed.transcript || options.transcript),
    usedLiveAI: true,
    dimensions: {
      clarity: Number(parsed.dimensions?.clarity ?? 75),
      grammar: Number(parsed.dimensions?.grammar ?? 75),
      fluency: Number(parsed.dimensions?.fluency ?? 75),
      vocabulary: Number(parsed.dimensions?.vocabulary ?? 75),
      presence: Number(parsed.dimensions?.presence ?? 75),
      structure: Number(parsed.dimensions?.structure ?? 75),
    },
    feedback: {
      summary: String(parsed.summary || ''),
      strengths: Array.isArray(parsed.strengths) ? parsed.strengths.map(String) : [],
      topFix: String(parsed.topFix || ''),
      upgrades: Array.isArray(parsed.upgrades)
        ? parsed.upgrades.map((u, i) => ({
            id: `up-${i}-${Date.now()}`,
            youSaid: String(u.youSaid || ''),
            naturalEveryday: String(u.naturalEveryday || ''),
            proReady: String(u.proReady || ''),
            why: String(u.why || ''),
            teluguTip: u.teluguTip ? String(u.teluguTip) : undefined,
          }))
        : [],
      roleplayFollowUp: parsed.roleplayFollowUp ? String(parsed.roleplayFollowUp) : undefined,
      payloadMode: options.payloadMode,
      payloadBytes: options.payloadBytes,
    },
  }
}

export async function evaluateRoleplayTurn(
  question: string,
  replyTranscript: string,
  teluguTips: boolean,
): Promise<{ replyFeedback: string; usedLiveAI: boolean; errorMessage?: string }> {
  const res = await callStudioGemini(
    'studio_roleplay_turn',
    `Respond briefly (2 sentences max) evaluating this spoken follow-up answer. ${teluguTips ? 'Include a 1-line Romanized Telugu encouragement tip.' : ''} Return ONLY JSON: { "replyFeedback": string }.`,
    [{ text: `Question: ${question}\nAnswer: ${replyTranscript}` }],
    350,
  )
  if (!res.usedLiveAI) {
    return {
      replyFeedback: replyTranscript.trim()
        ? 'Solid follow-up! You addressed the pushback directly — try pausing briefly before your concluding line for extra impact.'
        : 'Add a short voice or text answer to complete the roleplay turn.',
      usedLiveAI: false,
      errorMessage: res.errorMessage,
    }
  }
  const parsed = validateStudioJson(res.rawText, {
    replyFeedback: 'Great follow-up answer!',
  })
  return { replyFeedback: String(parsed.replyFeedback), usedLiveAI: true }
}
