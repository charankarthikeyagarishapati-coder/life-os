import { getTodayISO } from '../data/moneyConstants'
import type {
  CommunicationSession,
  StudioNote,
  StudioVlog,
  VocabBankItem,
} from '../types/studio'

const KEYS = {
  notes: 'lifeos.studio.notes.v1',
  vlogs: 'lifeos.studio.vlogs.v1',
  sessions: 'lifeos.studio.sessions.v1',
  vocab: 'lifeos.studio.vocab.v1',
  teluguTips: 'lifeos.studio.teluguTips.v1',
} as const

function safeLoad<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as unknown
    return (parsed as T) ?? fallback
  } catch {
    return fallback
  }
}

function safeSave<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore storage quota issues (video blobs live in IndexedDB, never here)
  }
}

function createSeedNotes(): StudioNote[] {
  const now = new Date().toISOString()
  return [
    {
      id: 'note-welcome-1',
      title: 'Speaking Goal — Natural Everyday English',
      content:
        'Focus on replacing "very good" and "actually" with clearer words. Practice explaining one Telugu cinema scene or project trade-off in 60 seconds every evening after badminton.',
      tags: ['Reflection', 'Cinema', 'Win'],
      mood: 4,
      pinned: true,
      createdAt: now,
      updatedAt: now,
    },
  ]
}

function createSeedVocab(): VocabBankItem[] {
  const today = getTodayISO()
  const now = new Date().toISOString()
  return [
    {
      id: 'vb-seed-1',
      itemType: 'mistake',
      original: 'I am having one doubt about this.',
      improved: 'I have a quick question about this.',
      explanation: 'In natural English, "have a question" is used instead of "am having a doubt".',
      teluguTip: 'Telugu lo "oka doubt undi" literal translate cheyakunda "I have a quick question" ani cheppandi — natural ga untundi.',
      exampleSentence: 'I have a quick question about how the proxy routes requests.',
      seenCount: 2,
      mastered: false,
      reviewStage: 0,
      nextReviewDate: today,
      createdAt: now,
    },
    {
      id: 'vb-seed-2',
      itemType: 'vocab',
      original: 'very good movie / story',
      improved: 'gripping / well-paced screenplay',
      explanation: 'Replaces vague "very good" with specific storytelling vocabulary.',
      teluguTip: '"Movie chala bagundi" badulu story tight ga unte "gripping screenplay" ani vaadandi.',
      exampleSentence: 'The director kept the second half gripping with strong character stakes.',
      seenCount: 1,
      mastered: false,
      reviewStage: 0,
      nextReviewDate: today,
      createdAt: now,
    },
  ]
}

export const studioStorage = {
  loadNotes(): StudioNote[] {
    const raw = localStorage.getItem(KEYS.notes)
    if (raw === null) {
      const seed = createSeedNotes()
      safeSave(KEYS.notes, seed)
      return seed
    }
    const parsed = safeLoad<StudioNote[]>(KEYS.notes, [])
    return Array.isArray(parsed) ? parsed : []
  },
  saveNotes(notes: StudioNote[]): void {
    safeSave(KEYS.notes, notes)
  },

  loadVlogs(): StudioVlog[] {
    const parsed = safeLoad<StudioVlog[]>(KEYS.vlogs, [])
    return Array.isArray(parsed) ? parsed : []
  },
  saveVlogs(vlogs: StudioVlog[]): void {
    // Strip large safety issues; cap thumbnails at 8 per vlog
    const compact = vlogs.map((v) => ({
      ...v,
      thumbnails: (v.thumbnails ?? []).slice(0, 8),
    }))
    safeSave(KEYS.vlogs, compact)
  },

  loadSessions(): CommunicationSession[] {
    const parsed = safeLoad<CommunicationSession[]>(KEYS.sessions, [])
    return Array.isArray(parsed) ? parsed : []
  },
  saveSessions(sessions: CommunicationSession[]): void {
    safeSave(KEYS.sessions, sessions)
  },

  loadVocab(): VocabBankItem[] {
    const raw = localStorage.getItem(KEYS.vocab)
    if (raw === null) {
      const seed = createSeedVocab()
      safeSave(KEYS.vocab, seed)
      return seed
    }
    const parsed = safeLoad<VocabBankItem[]>(KEYS.vocab, [])
    return Array.isArray(parsed) ? parsed : []
  },
  saveVocab(items: VocabBankItem[]): void {
    safeSave(KEYS.vocab, items)
  },

  loadTeluguTipsEnabled(): boolean {
    try {
      const raw = localStorage.getItem(KEYS.teluguTips)
      if (raw === 'false') return false
    } catch {
      // Ignore
    }
    return true
  },
  saveTeluguTipsEnabled(enabled: boolean): void {
    try {
      localStorage.setItem(KEYS.teluguTips, String(enabled))
    } catch {
      // Ignore
    }
  },
}
