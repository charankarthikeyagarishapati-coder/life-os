import { useState } from 'react'
import { getTodayISO } from '../data/moneyConstants'
import { plannerStorage } from '../services/plannerStorage'
import { studioStorage } from '../services/studioStorage'
import type {
  CommunicationSession,
  StudioExternalAction,
  StudioNote,
  StudioSubTab,
  StudioVlog,
  VocabBankItem,
} from '../types/studio'
import { mergeVocabBankItem } from '../utils/studioHelpers'
import { CommunicationCoachPanel } from '../components/studio/CommunicationCoachPanel'
import { NotesPanel } from '../components/studio/NotesPanel'
import { StudioProgressPanel } from '../components/studio/StudioProgressPanel'
import { VlogAnalyzerPanel } from '../components/studio/VlogAnalyzerPanel'
import { WorkspacePageHeader } from '../components/ui/WorkspacePageHeader'

interface StudioProps {
  externalAction?: StudioExternalAction | null
}

export default function Studio({ externalAction }: StudioProps) {
  const [activeTab, setActiveTab] = useState<StudioSubTab>('notes')
  const [notes, setNotes] = useState<StudioNote[]>(() => studioStorage.loadNotes())
  const [vlogs, setVlogs] = useState<StudioVlog[]>(() => studioStorage.loadVlogs())
  const [sessions, setSessions] = useState<CommunicationSession[]>(() =>
    studioStorage.loadSessions(),
  )
  const [vocabItems, setVocabItems] = useState<VocabBankItem[]>(() =>
    studioStorage.loadVocab(),
  )
  const [teluguTips, setTeluguTips] = useState<boolean>(() =>
    studioStorage.loadTeluguTipsEnabled(),
  )
  const [coachVlogSeed, setCoachVlogSeed] = useState<StudioVlog | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [handledNonce, setHandledNonce] = useState(0)
  const [createNoteNonce, setCreateNoteNonce] = useState(0)
  const [openRecorderNonce, setOpenRecorderNonce] = useState(0)

  if (externalAction && externalAction.nonce !== handledNonce) {
    setHandledNonce(externalAction.nonce)
    setActiveTab(externalAction.subTab)
    if (externalAction.createNewNote) setCreateNoteNonce((n) => n + 1)
    if (externalAction.openRecorder) setOpenRecorderNonce((n) => n + 1)
  }

  const showToast = (msg: string) => {
    setToast(msg)
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2500)
  }

  const saveNotes = (next: StudioNote[]) => {
    setNotes(next)
    studioStorage.saveNotes(next)
  }

  const saveVlogs = (next: StudioVlog[]) => {
    setVlogs(next)
    studioStorage.saveVlogs(next)
  }

  const saveSession = (session: CommunicationSession) => {
    const next = [session, ...sessions]
    setSessions(next)
    studioStorage.saveSessions(next)
  }

  const saveVocab = (next: VocabBankItem[]) => {
    setVocabItems(next)
    studioStorage.saveVocab(next)
  }

  const handleAddActionToPlanner = (text: string) => {
    const state = plannerStorage.loadState()
    const freshTask = {
      id: `studio-task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date: getTodayISO(),
      title: text,
      timeSlot: 'Anytime',
      category: 'Personal' as const,
      priority: 'Medium' as const,
      isTop3: false,
      completed: false,
      createdAt: new Date().toISOString(),
    }
    plannerStorage.saveState({
      ...state,
      tasks: [freshTask, ...state.tasks],
    })
    showToast(`Added "${text.slice(0, 32)}" to Day Planner`)
  }

  const handleSaveDiaryNote = (vlog: StudioVlog) => {
    const now = new Date().toISOString()
    const note: StudioNote = {
      id: `note-vlog-${Date.now()}`,
      title: `Diary: ${vlog.title}`,
      content: vlog.analysis?.executiveSummary || vlog.transcript || '',
      polishedContent: vlog.transcript || undefined,
      tags: ['Reflection'],
      mood: vlog.mood,
      pinned: false,
      sourceVlogId: vlog.id,
      actionItems: vlog.analysis?.actionItems,
      createdAt: now,
      updatedAt: now,
    }
    saveNotes([note, ...notes])
    setActiveTab('notes')
    showToast('Saved diary note linked to vlog.')
  }

  const dueCount = vocabItems.filter(
    (v) => !v.mastered && v.nextReviewDate <= getTodayISO(),
  ).length

  return (
    <div className="space-y-6">
      <WorkspacePageHeader<StudioSubTab>
        pageName="Studio"
        title="Studio"
        subtitle="Smart Notes, private on-device Daily Vlog Vault, English Communication Coach, and Word Bank."
        tabs={[
          { id: 'notes', label: 'Smart Notes', badge: notes.length || undefined },
          { id: 'vlogs', label: 'Vlog Vault', badge: vlogs.length || undefined },
          { id: 'coach', label: 'English Coach' },
          { id: 'progress', label: 'Progress & Bank', badge: dueCount || undefined },
        ]}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {toast && (
        <div
          role="status"
          className="rounded-xl border px-4 py-2 text-xs font-medium"
          style={{
            background: 'var(--positive-soft)',
            borderColor: 'var(--positive)',
            color: 'var(--positive)',
          }}
        >
          {toast}
        </div>
      )}

      {activeTab === 'notes' && (
        <NotesPanel
          notes={notes}
          onSaveNotes={saveNotes}
          onAddActionToPlanner={handleAddActionToPlanner}
          createNewNonce={createNoteNonce}
        />
      )}

      {activeTab === 'vlogs' && (
        <VlogAnalyzerPanel
          vlogs={vlogs}
          onSaveVlogs={saveVlogs}
          onSaveDiaryNote={handleSaveDiaryNote}
          onAddActionToPlanner={handleAddActionToPlanner}
          onCoachFromVlog={(vlog) => {
            setCoachVlogSeed(vlog)
            setActiveTab('coach')
          }}
          openRecorderNonce={openRecorderNonce}
        />
      )}

      {activeTab === 'coach' && (
        <CommunicationCoachPanel
          vlogs={vlogs}
          sessions={sessions}
          teluguTips={teluguTips}
          initialVlogSeed={coachVlogSeed}
          onToggleTeluguTips={(next) => {
            setTeluguTips(next)
            studioStorage.saveTeluguTipsEnabled(next)
          }}
          onSaveSession={saveSession}
          onSaveToVocabBank={(item) => {
            const next = mergeVocabBankItem(vocabItems, item, getTodayISO())
            saveVocab(next)
            showToast('Saved to Word & Mistake Bank')
          }}
        />
      )}

      {activeTab === 'progress' && (
        <StudioProgressPanel
          sessions={sessions}
          vocabItems={vocabItems}
          onSaveVocab={saveVocab}
        />
      )}
    </div>
  )
}
