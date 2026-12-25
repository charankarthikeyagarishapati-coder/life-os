import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CalendarPlus,
  Check,
  Loader2,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react'
import { NOTE_TAGS } from '../../data/studioConstants'
import { enhanceSmartNote } from '../../services/studioAiService'
import type { StudioNote } from '../../types/studio'
import {
  createLiveTranscriber,
  isSpeechRecognitionSupported,
} from '../../utils/mediaProcessor'
import { extractActionItemsSafe } from '../../utils/studioHelpers'

interface NotesPanelProps {
  notes: StudioNote[]
  onSaveNotes: (next: StudioNote[]) => void
  onAddActionToPlanner: (text: string) => void
  createNewNonce?: number
}

const MOOD_EMOJIS = ['😫', '😕', '😐', '🙂', '🔥']

export function NotesPanel({
  notes,
  onSaveNotes,
  onAddActionToPlanner,
  createNewNonce = 0,
}: NotesPanelProps) {
  const [selectedId, setSelectedId] = useState<string>(() => notes[0]?.id ?? '')
  const [search, setSearch] = useState('')
  const [filterTag, setFilterTag] = useState<string>('All')
  const [enhancing, setEnhancing] = useState(false)
  const [dictating, setDictating] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [customTag, setCustomTag] = useState('')
  const handledNonceRef = useRef(0)

  const transcriberRef = useRef<{ start: () => boolean; stop: () => void } | null>(null)

  const makeNoteId = () =>
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? `note-${crypto.randomUUID().slice(0, 8)}`
      : `note-${Date.now()}`

  const handleCreateNote = () => {
    const now = new Date().toISOString()
    const fresh: StudioNote = {
      id: makeNoteId(),
      title: 'Untitled Reflection',
      content: '',
      tags: ['Reflection'],
      mood: 3,
      pinned: false,
      createdAt: now,
      updatedAt: now,
    }
    onSaveNotes([fresh, ...notes])
    setSelectedId(fresh.id)
    setStatusMsg('New note created')
  }

  useEffect(() => {
    if (createNewNonce > 0 && createNewNonce !== handledNonceRef.current) {
      handledNonceRef.current = createNewNonce
      const id = window.setTimeout(() => {
        const now = new Date().toISOString()
        const fresh: StudioNote = {
          id: `note-cmd-${createNewNonce}`,
          title: 'Untitled Reflection',
          content: '',
          tags: ['Reflection'],
          mood: 3,
          pinned: false,
          createdAt: now,
          updatedAt: now,
        }
        onSaveNotes([fresh, ...notes])
        setSelectedId(fresh.id)
        setStatusMsg('New note created')
      }, 0)
      return () => window.clearTimeout(id)
    }
  }, [createNewNonce, notes, onSaveNotes])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return [...notes]
      .filter((n) => {
        if (filterTag !== 'All' && !n.tags.includes(filterTag)) return false
        if (!q) return true
        return `${n.title} ${n.content} ${n.tags.join(' ')}`.toLowerCase().includes(q)
      })
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
  }, [notes, search, filterTag])

  const activeNote =
    notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null

  const updateActive = (patch: Partial<StudioNote>) => {
    if (!activeNote) return
    onSaveNotes(
      notes.map((n) =>
        n.id === activeNote.id
          ? { ...n, ...patch, updatedAt: new Date().toISOString() }
          : n,
      ),
    )
  }

  const handleDeleteNote = (id: string) => {
    const next = notes.filter((n) => n.id !== id)
    onSaveNotes(next)
    if (selectedId === id) setSelectedId(next[0]?.id ?? '')
  }

  const toggleTag = (tag: string) => {
    if (!activeNote) return
    const nextTags = activeNote.tags.includes(tag)
      ? activeNote.tags.filter((t) => t !== tag)
      : [...activeNote.tags, tag]
    updateActive({ tags: nextTags })
  }

  const handleToggleDictate = () => {
    if (dictating) {
      transcriberRef.current?.stop()
      setDictating(false)
      return
    }
    if (!isSpeechRecognitionSupported()) {
      setStatusMsg('Browser speech-to-text is unsupported here — type directly or use Chrome/Edge.')
      return
    }
    const baseContent = activeNote?.content ?? ''
    const t = createLiveTranscriber({
      onText: (finalText, interimText) => {
        const merged = [baseContent, finalText, interimText].filter(Boolean).join(' ')
        updateActive({ content: merged })
      },
      onError: (err) => {
        setStatusMsg(`Mic error: ${err}`)
        setDictating(false)
      },
      onEnd: () => setDictating(false),
    })
    transcriberRef.current = t
    if (t.start()) {
      setDictating(true)
      setStatusMsg('Listening… speak naturally.')
    }
  }

  const handleAiEnhance = async () => {
    if (!activeNote || !activeNote.content.trim()) {
      setStatusMsg('Write or dictate a few lines first.')
      return
    }
    setEnhancing(true)
    setStatusMsg('Polishing note & extracting action items…')
    try {
      const res = await enhanceSmartNote(activeNote.content)
      updateActive({
        polishedContent: res.polishedContent,
        actionItems: extractActionItemsSafe(res.actionItems),
      })
      setStatusMsg(
        res.usedLiveAI
          ? 'Enhanced with Gemini AI.'
          : res.errorMessage
            ? `Fallback polish applied (${res.errorMessage})`
            : 'Enhanced locally (add Gemini key for live AI).',
      )
    } finally {
      setEnhancing(false)
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Left Note List */}
      <aside className="glass-card flex flex-col gap-3 rounded-2xl p-4 lg:col-span-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Smart Notes ({filtered.length})
          </h2>
          <button
            type="button"
            onClick={handleCreateNote}
            className="btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            New
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notes or tags..."
            className="w-full rounded-lg border py-1.5 pl-8 pr-3 text-xs focus:outline-none"
            style={{
              background: 'var(--card-muted)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {['All', ...NOTE_TAGS].map((tag) => (
            <button
              key={tag}
              type="button"
              onClick={() => setFilterTag(tag)}
              className="rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors"
              style={
                filterTag === tag
                  ? {
                      background: 'var(--accent-soft)',
                      borderColor: 'var(--accent-border)',
                      color: 'var(--accent-from)',
                    }
                  : {
                      background: 'var(--card-muted)',
                      borderColor: 'var(--border)',
                      color: 'var(--text-muted)',
                    }
              }
            >
              {tag}
            </button>
          ))}
        </div>

        <ul className="max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
          {filtered.length === 0 ? (
            <li className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              No notes match this filter.
            </li>
          ) : (
            filtered.map((n) => {
              const selected = activeNote?.id === n.id
              return (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedId(n.id)}
                    className="w-full rounded-xl border p-3 text-left transition-colors"
                    style={
                      selected
                        ? {
                            background: 'var(--accent-soft)',
                            borderColor: 'var(--accent-border)',
                          }
                        : {
                            background: 'var(--card-muted)',
                            borderColor: 'var(--border)',
                          }
                    }
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {n.pinned && <Pin className="mr-1 inline h-3 w-3" style={{ color: 'var(--accent-from)' }} />}
                        {n.title || 'Untitled'}
                      </span>
                      <span className="text-xs">{MOOD_EMOJIS[(n.mood || 3) - 1]}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {n.content || 'Empty draft…'}
                    </p>
                  </button>
                </li>
              )
            })
          )}
        </ul>
      </aside>

      {/* Right Editor */}
      <section className="glass-card flex flex-col gap-4 rounded-2xl p-5 lg:col-span-8">
        {!activeNote ? (
          <div className="flex min-h-[320px] flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              Create your first Smart Note
            </p>
            <button
              type="button"
              onClick={handleCreateNote}
              className="btn-primary rounded-xl px-4 py-2 text-xs font-semibold"
            >
              + New Note
            </button>
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border)' }}>
              <input
                type="text"
                value={activeNote.title}
                onChange={(e) => updateActive({ title: e.target.value })}
                placeholder="Note title..."
                className="font-display min-w-[180px] flex-1 bg-transparent text-lg font-bold focus:outline-none"
                style={{ color: 'var(--text-primary)' }}
              />
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateActive({ pinned: !activeNote.pinned })}
                  title="Pin note"
                  className="rounded-lg border p-1.5"
                  style={{
                    borderColor: activeNote.pinned ? 'var(--accent-border)' : 'var(--border)',
                    color: activeNote.pinned ? 'var(--accent-from)' : 'var(--text-muted)',
                  }}
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleToggleDictate}
                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium"
                  style={{
                    background: dictating ? 'var(--danger-soft)' : 'var(--card-muted)',
                    borderColor: dictating ? 'var(--danger)' : 'var(--border)',
                    color: dictating ? 'var(--danger)' : 'var(--text-primary)',
                  }}
                >
                  {dictating ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  {dictating ? 'Stop' : 'Dictate'}
                </button>
                <button
                  type="button"
                  disabled={enhancing}
                  onClick={() => void handleAiEnhance()}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                >
                  {enhancing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  AI Enhance
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNote(activeNote.id)}
                  aria-label="Delete note"
                  className="rounded-lg border p-1.5"
                  style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Mood & Tags */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                {NOTE_TAGS.map((tag) => {
                  const has = activeNote.tags.includes(tag)
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className="rounded-full border px-2 py-0.5 text-[10px] font-medium"
                      style={
                        has
                          ? {
                              background: 'var(--accent-soft)',
                              borderColor: 'var(--accent-border)',
                              color: 'var(--accent-from)',
                            }
                          : {
                              borderColor: 'var(--border)',
                              color: 'var(--text-muted)',
                            }
                      }
                    >
                      {tag}
                    </button>
                  )
                })}
                <input
                  type="text"
                  value={customTag}
                  onChange={(e) => setCustomTag(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && customTag.trim()) {
                      e.preventDefault()
                      toggleTag(customTag.trim())
                      setCustomTag('')
                    }
                  }}
                  placeholder="+ tag"
                  className="w-16 rounded-full border bg-transparent px-2 py-0.5 text-[10px] focus:outline-none"
                  style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
              </div>

              <div className="flex items-center gap-1">
                {MOOD_EMOJIS.map((em, i) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => updateActive({ mood: i + 1 })}
                    className={`rounded-md px-1.5 py-0.5 text-sm transition-transform ${
                      activeNote.mood === i + 1 ? 'scale-110 ring-1 ring-indigo-400' : 'opacity-50 hover:opacity-100'
                    }`}
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              value={activeNote.content}
              onChange={(e) => updateActive({ content: e.target.value })}
              rows={6}
              placeholder="Write freely about your day, wins, blockers, or ideas…"
              className="w-full resize-y rounded-xl border p-4 text-sm leading-relaxed focus:outline-none"
              style={{
                background: 'var(--card-muted)',
                borderColor: 'var(--border)',
                color: 'var(--text-primary)',
              }}
            />

            {/* Side-by-side Enhanced Output & Action Items */}
            {activeNote.polishedContent && (
              <div className="grid gap-3 md:grid-cols-2">
                <div
                  className="space-y-1.5 rounded-xl border p-3.5 text-xs"
                  style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}
                >
                  <p className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Original Thought
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    {activeNote.content}
                  </p>
                </div>
                <div
                  className="space-y-1.5 rounded-xl border p-3.5 text-xs"
                  style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}
                >
                  <p className="font-semibold" style={{ color: 'var(--accent-from)' }}>
                    Natural English / Structured
                  </p>
                  <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {activeNote.polishedContent}
                  </p>
                </div>
              </div>
            )}

            {activeNote.actionItems && activeNote.actionItems.length > 0 && (
              <div
                className="space-y-2 rounded-xl border p-3.5"
                style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}
              >
                <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Extracted Action Items
                </p>
                <ul className="space-y-1.5">
                  {activeNote.actionItems.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 text-xs">
                      <span style={{ color: 'var(--text-secondary)' }}>{item.text}</span>
                      <button
                        type="button"
                        disabled={item.addedToPlanner}
                        onClick={() => {
                          onAddActionToPlanner(item.text)
                          updateActive({
                            actionItems: activeNote.actionItems?.map((a) =>
                              a.id === item.id ? { ...a, addedToPlanner: true } : a,
                            ),
                          })
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold"
                        style={
                          item.addedToPlanner
                            ? { background: 'var(--positive-soft)', color: 'var(--positive)' }
                            : { background: 'var(--accent-soft)', color: 'var(--accent-from)' }
                        }
                      >
                        {item.addedToPlanner ? <Check className="h-3 w-3" /> : <CalendarPlus className="h-3 w-3" />}
                        {item.addedToPlanner ? 'Added' : 'Add to Day Planner'}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
              <span>{statusMsg ?? 'Auto-saved locally.'}</span>
              <span>
                Updated{' '}
                {new Date(activeNote.updatedAt).toLocaleTimeString([], {
                  hour: 'numeric',
                  minute: '2-digit',
                  hour12: true,
                })}
              </span>
            </div>
          </>
        )}
      </section>
    </div>
  )
}
