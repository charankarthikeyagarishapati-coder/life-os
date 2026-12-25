import { useMemo, useState } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Check, RotateCcw, Search, Trash2, Volume2 } from 'lucide-react'
import { getTodayISO } from '../../data/moneyConstants'
import type { CommunicationSession, VocabBankItem } from '../../types/studio'
import { advanceVocabMastery } from '../../utils/studioHelpers'

type BankFilter = 'due' | 'mistake' | 'vocab' | 'mastered'

interface StudioProgressPanelProps {
  sessions: CommunicationSession[]
  vocabItems: VocabBankItem[]
  onSaveVocab: (next: VocabBankItem[]) => void
}

export function StudioProgressPanel({
  sessions,
  vocabItems,
  onSaveVocab,
}: StudioProgressPanelProps) {
  const [filter, setFilter] = useState<BankFilter>('due')
  const [search, setSearch] = useState('')
  const [flippedIds, setFlippedIds] = useState<Set<string>>(new Set())
  const todayISO = getTodayISO()

  const chartData = useMemo(
    () =>
      [...sessions]
        .reverse()
        .slice(-12)
        .map((s, i) => ({
          label: `#${i + 1}`,
          overall: s.scores.overall,
          clarity: s.scores.clarity,
          grammar: s.scores.grammar,
          wpm: s.wpm,
        })),
    [sessions],
  )

  const filteredVocab = useMemo(() => {
    const q = search.trim().toLowerCase()
    return vocabItems.filter((item) => {
      if (filter === 'due' && (item.mastered || item.nextReviewDate > todayISO)) return false
      if (filter === 'mistake' && item.itemType !== 'mistake') return false
      if (filter === 'vocab' && item.itemType !== 'vocab') return false
      if (filter === 'mastered' && !item.mastered) return false
      if (!q) return true
      return `${item.original} ${item.improved} ${item.explanation}`.toLowerCase().includes(q)
    })
  }, [vocabItems, filter, search, todayISO])

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = 'en-IN'
    window.speechSynthesis.speak(u)
  }

  const toggleFlip = (id: string) => {
    setFlippedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const handleReview = (item: VocabBankItem, gotIt: boolean) => {
    onSaveVocab(
      vocabItems.map((v) =>
        v.id === item.id ? advanceVocabMastery(v, gotIt, todayISO) : v,
      ),
    )
  }

  const avgScore =
    sessions.length > 0
      ? Math.round(sessions.reduce((s, x) => s + x.scores.overall, 0) / sessions.length)
      : 0

  return (
    <div className="space-y-6">
      {/* Digest & Trend Chart */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="glass-card rounded-2xl p-5 lg:col-span-8">
          <h3 className="font-display text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
            Communication Score Trend
          </h3>
          {chartData.length === 0 ? (
            <p className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Complete a coaching session in Speak Live or From Vlog to plot progress.
            </p>
          ) : (
            <div className="mt-3 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="label" tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#94A3B8', fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--card-elevated)',
                      borderColor: 'var(--border-strong)',
                      borderRadius: 10,
                      color: 'var(--text-primary)',
                      fontSize: 12,
                    }}
                  />
                  <Line type="monotone" dataKey="overall" name="Overall" stroke="#818CF8" strokeWidth={2.5} dot={{ r: 3 }} />
                  <Line type="monotone" dataKey="clarity" name="Clarity" stroke="#22D3EE" strokeWidth={1.8} />
                  <Line type="monotone" dataKey="grammar" name="Grammar" stroke="#34D399" strokeWidth={1.8} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="glass-card flex flex-col justify-between gap-4 rounded-2xl p-5 lg:col-span-4">
          <div className="space-y-2">
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-from)' }}>
              Weekly AI Digest
            </p>
            <p className="font-display text-3xl font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {avgScore}
              <span className="text-sm font-medium" style={{ color: 'var(--text-muted)' }}> / 100 avg</span>
            </p>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {sessions.length === 0
                ? 'Start with a 60-second Telugu Cinema or Project Demo pitch to unlock personalized weekly insights.'
                : `Completed ${sessions.length} speaking session${sessions.length === 1 ? '' : 's'}. Focus next week on pausing silently instead of fillers and replacing vague adjectives.`}
            </p>
          </div>
          <div className="rounded-xl border p-3 text-xs" style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}>
            <p style={{ color: 'var(--text-muted)' }}>Cards Due Today</p>
            <p className="font-mono text-lg font-bold" style={{ color: 'var(--warning)' }}>
              {vocabItems.filter((i) => !i.mastered && i.nextReviewDate <= todayISO).length}
            </p>
          </div>
        </div>
      </div>

      {/* Interactive Mistake & Vocab Bank */}
      <section className="glass-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {([
              { id: 'due', label: 'Due Today' },
              { id: 'mistake', label: 'Mistakes' },
              { id: 'vocab', label: 'Vocab' },
              { id: 'mastered', label: 'Mastered' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className="rounded-full border px-3 py-1 text-xs font-medium"
                style={
                  filter === tab.id
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent-from)' }
                    : { borderColor: 'var(--border)', color: 'var(--text-secondary)' }
                }
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search word bank..."
              className="w-52 rounded-lg border py-1.5 pl-8 pr-3 text-xs focus:outline-none"
              style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
            />
          </div>
        </div>

        {filteredVocab.length === 0 ? (
          <p className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            No cards in this bucket.
          </p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {filteredVocab.map((item) => {
              const flipped = flippedIds.has(item.id)
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border p-4 text-xs"
                  style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => toggleFlip(item.id)}
                    className="space-y-1.5 text-left"
                  >
                    <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="uppercase">{item.itemType} · Seen {item.seenCount}×</span>
                      <span>{flipped ? 'Showing Upgrade' : 'Tap to reveal'}</span>
                    </div>
                    {flipped ? (
                      <>
                        <p className="text-sm font-semibold" style={{ color: 'var(--positive)' }}>
                          {item.improved}
                        </p>
                        <p style={{ color: 'var(--text-secondary)' }}>{item.explanation}</p>
                        {item.teluguTip && (
                          <p className="text-[11px]" style={{ color: 'var(--accent-to)' }}>
                            Telugu: {item.teluguTip}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                        &ldquo;{item.original}&rdquo;
                      </p>
                    )}
                  </button>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'var(--border)' }}>
                    <button
                      type="button"
                      onClick={() => speak(flipped ? item.improved : item.original)}
                      className="inline-flex items-center gap-1 text-[11px]"
                      style={{ color: 'var(--accent-from)' }}
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                      Listen
                    </button>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleReview(item, false)}
                        className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px]"
                        style={{ borderColor: 'var(--border)', color: 'var(--text-secondary)' }}
                      >
                        <RotateCcw className="h-3 w-3" />
                        Again
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReview(item, true)}
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold"
                        style={{ background: 'var(--positive-soft)', color: 'var(--positive)' }}
                      >
                        <Check className="h-3 w-3" />
                        Got it
                      </button>
                      <button
                        type="button"
                        onClick={() => onSaveVocab(vocabItems.filter((v) => v.id !== item.id))}
                        aria-label="Delete card"
                        className="rounded p-1"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
