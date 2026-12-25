import type {
  CommDimensionScores,
  CommSentenceUpgrade,
  FillerHit,
  FillerPaceAnalysis,
  StudioActionItem,
  TranscriptSegment,
  VocabBankItem,
} from '../types/studio'

const FILLER_PHRASES = [
  'you know',
  'so yeah',
  'kind of',
  'sort of',
  'uhh',
  'erm',
  'um',
  'uh',
  'like',
  'actually',
  'basically',
  'literally',
  'means',
]

const VAGUE_WORDS = ['good', 'very', 'nice', 'thing', 'stuff', 'really']

const REVIEW_INTERVAL_DAYS = [1, 3, 7, 14]

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, Math.round(value)))
}

function addDaysISO(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`)
  if (!Number.isFinite(base.getTime())) return isoDate
  base.setDate(base.getDate() + days)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Deterministically analyzes filler words (exact character indices), WPM,
 * average sentence length, and vague-word repetition ratios.
 */
export function analyzeFillersAndPace(
  transcript: string,
  durationSec: number,
): FillerPaceAnalysis {
  const text = transcript ?? ''
  const words = text
    .trim()
    .split(/\s+/)
    .filter((w) => /[a-zA-Z0-9]/.test(w))
  const wordCount = words.length
  const safeDuration = Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  const wpm = safeDuration > 0 ? Math.round((wordCount / safeDuration) * 60) : 0

  const sentences = text
    .split(/[.!?]+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
  const avgSentenceLength =
    sentences.length > 0 ? Math.round((wordCount / sentences.length) * 10) / 10 : wordCount

  // Sort longest-first so multi-word phrases like "so yeah" / "you know" match before single words
  const sortedFillers = [...FILLER_PHRASES].sort((a, b) => b.length - a.length)
  const escaped = sortedFillers.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const fillerRegex = new RegExp(`\\b(?:${escaped.join('|')})\\b`, 'gi')

  const fillerHits: FillerHit[] = []
  const fillerCountsByWord: Record<string, number> = {}
  let match: RegExpExecArray | null
  while ((match = fillerRegex.exec(text)) !== null) {
    const word = match[0].toLowerCase()
    fillerHits.push({
      word,
      start: match.index,
      end: match.index + match[0].length,
    })
    fillerCountsByWord[word] = (fillerCountsByWord[word] ?? 0) + 1
  }

  const fillerCount = fillerHits.length
  const fillersPerMin =
    safeDuration > 0 ? Math.round((fillerCount / (safeDuration / 60)) * 10) / 10 : 0

  // Vague word repetition analysis
  const vagueRegex = new RegExp(`\\b(?:${VAGUE_WORDS.join('|')})\\b`, 'gi')
  const vagueCountsByWord: Record<string, number> = {}
  let vagueWordCount = 0
  while ((match = vagueRegex.exec(text)) !== null) {
    const w = match[0].toLowerCase()
    vagueCountsByWord[w] = (vagueCountsByWord[w] ?? 0) + 1
    vagueWordCount += 1
  }
  const vagueWordRatio =
    wordCount > 0 ? Math.round((vagueWordCount / wordCount) * 1000) / 10 : 0

  return {
    wordCount,
    wpm,
    avgSentenceLength,
    fillerCount,
    fillersPerMin,
    fillerHits,
    fillerCountsByWord,
    vagueWordCount,
    vagueWordRatio,
    vagueCountsByWord,
  }
}

/** Clamped 0–100 normalized composite score across all 6 communication dimensions. */
export function computeCompositeScore(
  dimensions: Partial<Omit<CommDimensionScores, 'overall'>>,
): number {
  const vals = [
    clampScore(dimensions.clarity ?? 0),
    clampScore(dimensions.grammar ?? 0),
    clampScore(dimensions.fluency ?? 0),
    clampScore(dimensions.vocabulary ?? 0),
    clampScore(dimensions.presence ?? 0),
    clampScore(dimensions.structure ?? 0),
  ]
  const sum = vals.reduce((a, b) => a + b, 0)
  return clampScore(sum / vals.length)
}

/** Safely extracts normalized action items from unknown AI output. */
export function extractActionItemsSafe(raw: unknown): StudioActionItem[] {
  if (!Array.isArray(raw)) return []
  const items: StudioActionItem[] = []
  for (let i = 0; i < raw.length; i++) {
    const entry = raw[i]
    const text =
      typeof entry === 'string'
        ? entry.trim()
        : entry && typeof entry === 'object' && 'text' in entry && typeof entry.text === 'string'
          ? entry.text.trim()
          : ''
    if (!text) continue
    items.push({
      id: `act-${i}-${text.slice(0, 12).toLowerCase().replace(/[^a-z0-9]/g, '')}`,
      text,
      addedToPlanner: false,
    })
  }
  return items
}

/**
 * Safe JSON validator / coercer for Gemini Studio responses.
 * Never throws on malformed or partial JSON — always returns sane defaults.
 */
export function validateStudioJson<T extends Record<string, unknown>>(
  raw: string,
  defaults: T,
): T {
  if (!raw || typeof raw !== 'string') return { ...defaults }
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
  try {
    const parsed = JSON.parse(cleaned) as unknown
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ...defaults }
    }
    return { ...defaults, ...(parsed as Partial<T>) }
  } catch {
    // Attempt extracting outermost JSON object
    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start >= 0 && end > start) {
      try {
        const sliced = JSON.parse(cleaned.slice(start, end + 1)) as unknown
        if (sliced && typeof sliced === 'object' && !Array.isArray(sliced)) {
          return { ...defaults, ...(sliced as Partial<T>) }
        }
      } catch {
        // Fallback to defaults below
      }
    }
    return { ...defaults }
  }
}

/**
 * Case-insensitive deduplication + seenCount increment + spaced-repetition
 * interval advance (+1d -> +3d -> +7d -> +14d on mastery checks).
 */
export function mergeVocabBankItem(
  existing: VocabBankItem[],
  incoming: Omit<VocabBankItem, 'id' | 'seenCount' | 'mastered' | 'reviewStage' | 'nextReviewDate' | 'createdAt'>,
  todayISO: string,
): VocabBankItem[] {
  const normOrig = incoming.original.trim().toLowerCase()
  const normImp = incoming.improved.trim().toLowerCase()
  const matchIdx = existing.findIndex(
    (item) =>
      item.itemType === incoming.itemType &&
      item.original.trim().toLowerCase() === normOrig &&
      item.improved.trim().toLowerCase() === normImp,
  )

  if (matchIdx >= 0) {
    const current = existing[matchIdx]
    const nextStage = Math.min(REVIEW_INTERVAL_DAYS.length - 1, current.reviewStage)
    const updated: VocabBankItem = {
      ...current,
      seenCount: current.seenCount + 1,
      explanation: incoming.explanation || current.explanation,
      teluguTip: incoming.teluguTip || current.teluguTip,
      exampleSentence: incoming.exampleSentence || current.exampleSentence,
      reviewStage: nextStage,
    }
    const next = [...existing]
    next[matchIdx] = updated
    return next
  }

  const created: VocabBankItem = {
    ...incoming,
    id: `vb-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    seenCount: 1,
    mastered: false,
    reviewStage: 0,
    nextReviewDate: addDaysISO(todayISO, REVIEW_INTERVAL_DAYS[0]),
    createdAt: new Date().toISOString(),
  }
  return [created, ...existing]
}

export function advanceVocabMastery(
  item: VocabBankItem,
  gotIt: boolean,
  todayISO: string,
): VocabBankItem {
  if (!gotIt) {
    return {
      ...item,
      mastered: false,
      reviewStage: 0,
      nextReviewDate: addDaysISO(todayISO, 1),
    }
  }
  const nextStage = Math.min(REVIEW_INTERVAL_DAYS.length - 1, item.reviewStage + 1)
  const mastered = item.reviewStage >= REVIEW_INTERVAL_DAYS.length - 1
  return {
    ...item,
    mastered,
    reviewStage: nextStage,
    nextReviewDate: addDaysISO(todayISO, REVIEW_INTERVAL_DAYS[nextStage]),
  }
}

/**
 * Produces strictly non-overlapping highlight segments for fillers and phrasing issues
 * so reconstructing `segments.map(s => s.text).join('') === transcript` ALWAYS holds.
 */
export function buildHighlightedTranscriptSegments(
  transcript: string,
  fillers: FillerHit[],
  issues: CommSentenceUpgrade[],
): TranscriptSegment[] {
  if (!transcript) return []

  type Span = {
    start: number
    end: number
    kind: 'filler' | 'issue'
    label?: string
    upgradeId?: string
  }

  const rawSpans: Span[] = []
  for (const f of fillers) {
    if (f.start >= 0 && f.end > f.start && f.end <= transcript.length) {
      rawSpans.push({ start: f.start, end: f.end, kind: 'filler', label: f.word })
    }
  }

  const lowerText = transcript.toLowerCase()
  for (const up of issues) {
    const phrase = up.youSaid.trim()
    if (!phrase) continue
    const idx =
      typeof up.startIndex === 'number' && up.startIndex >= 0
        ? up.startIndex
        : lowerText.indexOf(phrase.toLowerCase())
    if (idx >= 0 && idx + phrase.length <= transcript.length) {
      rawSpans.push({
        start: idx,
        end: idx + phrase.length,
        kind: 'issue',
        label: up.why,
        upgradeId: up.id,
      })
    }
  }

  // Sort by start ascending; prioritize 'filler' slightly on exact tie or longer issue first
  rawSpans.sort((a, b) => a.start - b.start || (a.kind === 'filler' ? -1 : 1) || b.end - a.end)

  // Filter overlaps strictly so segments never duplicate or reorder characters
  const accepted: Span[] = []
  let cursor = 0
  for (const sp of rawSpans) {
    if (sp.start < cursor) continue
    accepted.push(sp)
    cursor = sp.end
  }

  const segments: TranscriptSegment[] = []
  let pos = 0
  for (const sp of accepted) {
    if (sp.start > pos) {
      segments.push({ text: transcript.slice(pos, sp.start), kind: 'normal' })
    }
    segments.push({
      text: transcript.slice(sp.start, sp.end),
      kind: sp.kind,
      label: sp.label,
      upgradeId: sp.upgradeId,
    })
    pos = sp.end
  }
  if (pos < transcript.length) {
    segments.push({ text: transcript.slice(pos), kind: 'normal' })
  }
  return segments
}

export function formatSecondsMMSS(totalSec: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0))
  const m = String(Math.floor(safe / 60)).padStart(2, '0')
  const s = String(safe % 60).padStart(2, '0')
  return `${m}:${s}`
}
