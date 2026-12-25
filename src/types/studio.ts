export type StudioSubTab = 'notes' | 'vlogs' | 'coach' | 'progress'

export type StudioAiMode =
  | 'studio_note_enhance'
  | 'studio_vlog_analyze'
  | 'studio_comm_coach'
  | 'studio_roleplay_turn'

export type StudioAnalysisPayloadMode =
  | 'Audio + Vision'
  | 'Transcript + Vision'
  | 'Text Only'

export interface StudioActionItem {
  id: string
  text: string
  addedToPlanner?: boolean
}

export interface StudioNote {
  id: string
  title: string
  content: string
  polishedContent?: string
  tags: string[]
  mood: number // 1..5
  pinned: boolean
  sourceVlogId?: string
  actionItems?: StudioActionItem[]
  createdAt: string
  updatedAt: string
}

export interface VlogTimelineChapter {
  timeSec: number
  timestamp: string // e.g. "00:18"
  label: string
  summary: string
}

export interface VlogAnalysis {
  executiveSummary: string
  moodArc: string
  wins: string[]
  blockers: string[]
  visualDeliveryCheck: {
    lighting: string
    eyeContact: string
    framing: string
    posture: string
    energy: string
  }
  timeline: VlogTimelineChapter[]
  actionItems: StudioActionItem[]
  payloadMode: StudioAnalysisPayloadMode
  payloadBytes?: number
}

export interface StudioVlog {
  id: string
  title: string
  recordedDate: string // YYYY-MM-DD
  durationSec: number
  transcript: string
  analysis?: VlogAnalysis
  thumbnails: string[] // Small compressed JPEG data URLs (<= 480px)
  commSessionId?: string
  mood: number // 1..5
  englishScore?: number
  storageMode: 'local_idb' | 'cloud'
  hasLocalBlob: boolean
  createdAt: string
  updatedAt: string
}

export interface CommDimensionScores {
  clarity: number // 0..100
  grammar: number // 0..100
  fluency: number // 0..100
  vocabulary: number // 0..100
  presence: number // 0..100
  structure: number // 0..100
  overall: number // 0..100
}

export interface CommSentenceUpgrade {
  id: string
  youSaid: string
  naturalEveryday: string
  proReady: string
  why: string
  teluguTip?: string
  startIndex?: number
  endIndex?: number
  savedToBank?: boolean
}

export interface CommFeedback {
  summary: string
  strengths: string[]
  topFix: string
  upgrades: CommSentenceUpgrade[]
  roleplayFollowUp?: string
  roleplayReplyFeedback?: string
  payloadMode: StudioAnalysisPayloadMode
  payloadBytes?: number
}

export interface CommunicationSession {
  id: string
  sourceType: 'vlog' | 'practice' | 'text'
  sourceVlogId?: string
  topic: string
  transcript: string
  scores: CommDimensionScores
  feedback: CommFeedback
  wpm: number
  fillerCount: number
  durationSec: number
  createdAt: string
}

export interface VocabBankItem {
  id: string
  itemType: 'mistake' | 'vocab'
  original: string
  improved: string
  explanation: string
  teluguTip?: string
  exampleSentence: string
  seenCount: number
  mastered: boolean
  reviewStage: number // 0 (+1d), 1 (+3d), 2 (+7d), 3 (+14d)
  nextReviewDate: string // YYYY-MM-DD
  createdAt: string
}

export interface FillerHit {
  word: string
  start: number
  end: number
}

export interface FillerPaceAnalysis {
  wordCount: number
  wpm: number
  avgSentenceLength: number
  fillerCount: number
  fillersPerMin: number
  fillerHits: FillerHit[]
  fillerCountsByWord: Record<string, number>
  vagueWordCount: number
  vagueWordRatio: number
  vagueCountsByWord: Record<string, number>
}

export interface TranscriptSegment {
  text: string
  kind: 'normal' | 'filler' | 'issue'
  label?: string
  upgradeId?: string
}

export interface StudioExternalAction {
  subTab: StudioSubTab
  openRecorder?: boolean
  createNewNote?: boolean
  nonce: number
}
