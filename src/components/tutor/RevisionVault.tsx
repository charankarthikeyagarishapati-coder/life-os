import { useMemo, useState } from 'react'
import {
  BookMarked,
  Check,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import {
  SUBJECT_BADGE_CLASSES,
  SUBJECT_TAGS,
} from '../../data/tutorConstants'
import type { RevisionCard, SubjectTag } from '../../types/tutor'

interface RevisionVaultProps {
  cards: RevisionCard[]
  onAddNote: (note: {
    subject: SubjectTag
    topic: string
    stepTitle: string
    personalNote: string
    formula?: string
  }) => void
  onUpdatePersonalNote: (id: string, personalNote: string) => void
  onDeleteCard: (id: string) => void
}

export function RevisionVault({
  cards,
  onAddNote,
  onUpdatePersonalNote,
  onDeleteCard,
}: RevisionVaultProps) {
  const [query, setQuery] = useState('')
  const [subjectFilter, setSubjectFilter] = useState<'All' | SubjectTag>('All')
  const [showAddForm, setShowAddForm] = useState(false)
  const [savedId, setSavedId] = useState<string | null>(null)

  const [newSubject, setNewSubject] = useState<SubjectTag>('Math')
  const [newTopic, setNewTopic] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newFormula, setNewFormula] = useState('')
  const [newNote, setNewNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const filteredCards = useMemo(() => {
    const q = query.trim().toLowerCase()
    return cards.filter((card) => {
      if (subjectFilter !== 'All' && card.subject !== subjectFilter) {
        return false
      }
      if (!q) return true
      return (
        card.topic.toLowerCase().includes(q) ||
        card.stepTitle.toLowerCase().includes(q) ||
        card.subject.toLowerCase().includes(q) ||
        card.personalNote.toLowerCase().includes(q) ||
        card.takeaways.some((t) => t.toLowerCase().includes(q)) ||
        card.formulas.some((f) => f.toLowerCase().includes(q))
      )
    })
  }, [cards, query, subjectFilter])

  const groupedBySubject = useMemo(() => {
    const map = new Map<SubjectTag, RevisionCard[]>()
    for (const card of filteredCards) {
      const list = map.get(card.subject) ?? []
      list.push(card)
      map.set(card.subject, list)
    }
    return Array.from(map.entries())
  }, [filteredCards])

  const handleNoteInput = (id: string, value: string) => {
    onUpdatePersonalNote(id, value)
    setSavedId(id)
    window.setTimeout(() => {
      setSavedId((cur) => (cur === id ? null : cur))
    }, 1200)
  }

  const handleCreateNote = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTopic.trim() || !newNote.trim()) {
      setFormError('Enter both a topic/title and your quick note.')
      return
    }
    onAddNote({
      subject: newSubject,
      topic: newTopic.trim(),
      stepTitle: newTitle.trim() || 'Quick Revision Note',
      personalNote: newNote.trim(),
      formula: newFormula.trim() || undefined,
    })
    setNewTopic('')
    setNewTitle('')
    setNewFormula('')
    setNewNote('')
    setFormError(null)
    setShowAddForm(false)
  }

  return (
    <section
      aria-label="Revision Vault"
      className="space-y-5 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30 sm:p-6"
    >
      {/* Top Toolbar */}
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-white">
            <BookMarked className="h-5 w-5 text-emerald-400" />
            Revision Vault
          </h2>
          <p className="mt-0.5 text-xs text-slate-300">
            Key takeaways and formulas auto-save here every time you mark a step
            Mastered.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-300"
        >
          {showAddForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showAddForm ? 'Close Form' : 'Add Quick Note'}
        </button>
      </div>

      {/* Add Personal Quick Note Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreateNote}
          className="space-y-3 rounded-xl border border-slate-600 bg-slate-950 p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <select
              value={newSubject}
              onChange={(e) => setNewSubject(e.target.value as SubjectTag)}
              className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-400 focus:outline-none"
            >
              {SUBJECT_TAGS.map((tag) => (
                <option key={tag} value={tag} className="bg-slate-900">
                  {tag}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newTopic}
              onChange={(e) => setNewTopic(e.target.value)}
              placeholder="Topic (e.g., Binary Trees)"
              className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
            />
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Short label (optional)"
              className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
            />
          </div>

          <input
            type="text"
            value={newFormula}
            onChange={(e) => setNewFormula(e.target.value)}
            placeholder="Formula / rule shortcut (optional, e.g., Edges = N − 1)"
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 font-mono text-xs text-cyan-200 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
          />

          <textarea
            rows={2}
            value={newNote}
            onChange={(e) => setNewNote(e.target.value)}
            placeholder="Write your quick exam revision takeaway..."
            className="w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-slate-50 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {formError ? (
              <p className="text-xs font-semibold text-red-300">{formError}</p>
            ) : (
              <span className="text-xs text-slate-400">
                Saved immediately to localStorage under {newSubject}.
              </span>
            )}
            <button
              type="submit"
              className="rounded-lg bg-emerald-400 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300"
            >
              Save to Vault
            </button>
          </div>
        </form>
      )}

      {/* Search & Subject Filter Pills */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search takeaways, formulas, topics..."
            aria-label="Search revision vault"
            className="w-full rounded-xl border border-slate-600 bg-slate-950 py-2 pl-9 pr-3 text-sm text-slate-50 placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/30"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', ...SUBJECT_TAGS] as const).map((tag) => {
            const active = subjectFilter === tag
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setSubjectFilter(tag)}
                className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-cyan-400 bg-cyan-500/20 text-cyan-100'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500 hover:text-white'
                }`}
              >
                {tag}
              </button>
            )
          })}
        </div>
      </div>

      {/* Grouped Cards */}
      {groupedBySubject.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-6 py-12 text-center">
          <BookMarked className="mx-auto h-9 w-9 text-slate-500" />
          <p className="mt-3 text-sm font-semibold text-slate-200">
            {cards.length === 0
              ? 'Your Revision Vault is empty'
              : 'No saved cards match your search'}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            {cards.length === 0
              ? 'Mark any roadmap step as Mastered to automatically archive its takeaways & formulas, or add a personal quick note above.'
              : 'Try clearing the search box or switching the subject filter.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedBySubject.map(([subject, subjectCards]) => (
            <div key={subject} className="space-y-3">
              <div className="flex items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-0.5 text-xs font-bold ${SUBJECT_BADGE_CLASSES[subject]}`}
                >
                  {subject}
                </span>
                <span className="text-xs font-medium text-slate-400">
                  {subjectCards.length}{' '}
                  {subjectCards.length === 1 ? 'card' : 'cards'}
                </span>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {subjectCards.map((card) => (
                  <article
                    key={card.id}
                    className="flex flex-col justify-between gap-4 rounded-xl border border-slate-700 bg-slate-950/90 p-4 shadow-md"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-300">
                            {card.topic}
                          </p>
                          <h3 className="text-base font-bold text-white">
                            {card.stepTitle}
                          </h3>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteCard(card.id)}
                          aria-label={`Delete revision card ${card.stepTitle}`}
                          title="Delete card"
                          className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-500/20 hover:text-red-300"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      {card.takeaways.length > 0 && (
                        <ul className="space-y-1.5">
                          {card.takeaways.map((point) => (
                            <li
                              key={point}
                              className="flex items-start gap-2 text-xs leading-relaxed text-slate-200"
                            >
                              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                              <span>{point}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {card.formulas.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {card.formulas.map((f) => (
                            <code
                              key={f}
                              className="rounded-lg border border-cyan-400/35 bg-cyan-500/15 px-2.5 py-1 font-mono text-xs font-medium text-cyan-100"
                            >
                              {f}
                            </code>
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Inline Editable Personal Note */}
                    <div className="space-y-1 border-t border-slate-800 pt-3">
                      <div className="flex items-center justify-between">
                        <label
                          htmlFor={`note-${card.id}`}
                          className="text-[11px] font-semibold uppercase tracking-wider text-slate-300"
                        >
                          Personal Quick Note
                        </label>
                        {savedId === card.id && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                            <Check className="h-3 w-3" />
                            Saved
                          </span>
                        )}
                      </div>
                      <textarea
                        id={`note-${card.id}`}
                        rows={2}
                        value={card.personalNote}
                        onChange={(e) => handleNoteInput(card.id, e.target.value)}
                        placeholder="Add your own shortcut or exam reminder..."
                        className="w-full resize-none rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
