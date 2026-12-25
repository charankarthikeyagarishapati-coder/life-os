import { useMemo, useRef, useState } from 'react'
import {
  BookmarkPlus,
  Check,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Volume2,
} from 'lucide-react'
import { TOPIC_PACKS } from '../../data/studioConstants'
import {
  coachCommunication,
  evaluateRoleplayTurn,
} from '../../services/studioAiService'
import type {
  CommSentenceUpgrade,
  CommunicationSession,
  StudioVlog,
  VocabBankItem,
} from '../../types/studio'
import {
  createLiveTranscriber,
  isSpeechRecognitionSupported,
} from '../../utils/mediaProcessor'
import {
  analyzeFillersAndPace,
  buildHighlightedTranscriptSegments,
  computeCompositeScore,
  formatSecondsMMSS,
} from '../../utils/studioHelpers'
import { AiCopilotOrb } from '../three/AiCopilotOrb'

type CoachSource = 'vlog' | 'practice' | 'text'

interface CommunicationCoachPanelProps {
  vlogs: StudioVlog[]
  sessions: CommunicationSession[]
  teluguTips: boolean
  initialVlogSeed?: StudioVlog | null
  onToggleTeluguTips: (next: boolean) => void
  onSaveSession: (session: CommunicationSession) => void
  onSaveToVocabBank: (
    item: Omit<VocabBankItem, 'id' | 'seenCount' | 'mastered' | 'reviewStage' | 'nextReviewDate' | 'createdAt'>,
  ) => void
}

export function CommunicationCoachPanel({
  vlogs,
  sessions,
  teluguTips,
  initialVlogSeed,
  onToggleTeluguTips,
  onSaveSession,
  onSaveToVocabBank,
}: CommunicationCoachPanelProps) {
  const [source, setSource] = useState<CoachSource>(
    initialVlogSeed ? 'vlog' : 'practice',
  )
  const [selectedTopicId, setSelectedTopicId] = useState(TOPIC_PACKS[0].id)
  const [transcript, setTranscript] = useState(initialVlogSeed?.transcript ?? '')
  const [durationSec, setDurationSec] = useState(initialVlogSeed?.durationSec ?? 60)
  const [listening, setListening] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [activeSession, setActiveSession] = useState<CommunicationSession | null>(
    sessions[0] ?? null,
  )
  const [ttsSpeed, setTtsSpeed] = useState<0.85 | 1>(1)
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set())
  const [shadowId, setShadowId] = useState<string | null>(null)
  const [shadowText, setShadowText] = useState('')
  const [roleplayReply, setRoleplayReply] = useState('')
  const [roleplayFeedback, setRoleplayFeedback] = useState<string | null>(null)
  const [roleplayBusy, setRoleplayBusy] = useState(false)
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  const transcriberRef = useRef<{ start: () => boolean; stop: () => void } | null>(null)
  const recStartRef = useRef<number>(0)

  const topicPack =
    TOPIC_PACKS.find((t) => t.id === selectedTopicId) ?? TOPIC_PACKS[0]
  const prevSession = sessions.length >= 2 ? sessions[1] : null

  const liveAnalysis = useMemo(
    () => analyzeFillersAndPace(transcript, durationSec),
    [transcript, durationSec],
  )

  const highlightedSegments = useMemo(() => {
    if (!activeSession) return []
    const stats = analyzeFillersAndPace(activeSession.transcript, activeSession.durationSec)
    return buildHighlightedTranscriptSegments(
      activeSession.transcript,
      stats.fillerHits,
      activeSession.feedback.upgrades,
    )
  }, [activeSession])

  const speakText = (text: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setStatusMsg('Voice playback is not supported on this mobile browser.')
      return
    }
    try {
      window.speechSynthesis.cancel()
      const utter = new SpeechSynthesisUtterance(text)
      utter.lang = 'en-IN'
      utter.rate = ttsSpeed
      const voices = window.speechSynthesis.getVoices()
      const enVoice = voices.find((v) => v.lang.startsWith('en'))
      if (enVoice) utter.voice = enVoice
      window.speechSynthesis.speak(utter)
    } catch {
      setStatusMsg('Could not play voice sample on this browser.')
    }
  }

  const toggleLivePractice = () => {
    if (listening) {
      transcriberRef.current?.stop()
      setListening(false)
      const elapsed = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000))
      setDurationSec(elapsed)
      return
    }
    if (!isSpeechRecognitionSupported()) {
      setStatusMsg('Live speech-to-text requires Chrome/Edge — paste or type your answer below.')
      return
    }
    setTranscript('')
    recStartRef.current = Date.now()
    const t = createLiveTranscriber({
      onText: (finalText, interim) => setTranscript([finalText, interim].filter(Boolean).join(' ')),
      onError: (err) => {
        setStatusMsg(`Mic error: ${err}`)
        setListening(false)
      },
      onEnd: () => setListening(false),
    })
    transcriberRef.current = t
    if (t.start()) {
      setListening(true)
      setStatusMsg('Recording live answer… click Stop when done.')
    }
  }

  const handleAnalyze = async () => {
    if (!transcript.trim()) {
      setStatusMsg('Record or paste a few sentences first.')
      return
    }
    setAnalyzing(true)
    setStatusMsg(null)
    setRoleplayFeedback(null)
    setRoleplayReply('')
    try {
      const topicTitle =
        source === 'vlog'
          ? initialVlogSeed?.title ?? 'Daily Vlog'
          : source === 'practice'
            ? topicPack.title
            : 'Free Text Review'

      const stats = analyzeFillersAndPace(transcript, durationSec)
      const res = await coachCommunication({
        topic: topicTitle,
        transcript,
        durationSec,
        teluguTips,
        payloadMode: 'Text Only',
        payloadBytes: transcript.length,
      })

      const overall = computeCompositeScore(res.dimensions)
      const session: CommunicationSession = {
        id: `comm-${Date.now()}`,
        sourceType: source,
        sourceVlogId: source === 'vlog' ? initialVlogSeed?.id : undefined,
        topic: topicTitle,
        transcript: res.transcript,
        scores: { ...res.dimensions, overall },
        feedback: res.feedback,
        wpm: stats.wpm,
        fillerCount: stats.fillerCount,
        durationSec,
        createdAt: new Date().toISOString(),
      }
      setActiveSession(session)
      onSaveSession(session)
      setStatusMsg(
        res.usedLiveAI
          ? 'Coached by Gemini AI.'
          : res.errorMessage
            ? `Scored locally (${res.errorMessage})`
            : 'Scored locally (add Gemini key for full AI rewrites).',
      )
    } finally {
      setAnalyzing(false)
    }
  }

  const handleSaveUpgrade = (u: CommSentenceUpgrade) => {
    onSaveToVocabBank({
      itemType: 'mistake',
      original: u.youSaid,
      improved: u.naturalEveryday,
      explanation: u.why,
      teluguTip: u.teluguTip,
      exampleSentence: u.proReady,
    })
    setSavedIds((prev) => new Set(prev).add(u.id))
  }

  const handleRoleplaySubmit = async () => {
    if (!activeSession?.feedback.roleplayFollowUp || !roleplayReply.trim()) return
    setRoleplayBusy(true)
    try {
      const res = await evaluateRoleplayTurn(
        activeSession.feedback.roleplayFollowUp,
        roleplayReply,
        teluguTips,
      )
      setRoleplayFeedback(res.replyFeedback)
    } finally {
      setRoleplayBusy(false)
    }
  }

  const handleStartShadow = (targetId: string) => {
    if (shadowId === targetId) {
      transcriberRef.current?.stop()
      setShadowId(null)
      return
    }
    if (!isSpeechRecognitionSupported()) {
      setStatusMsg('Shadow drill requires Chrome/Edge mic speech recognition.')
      return
    }
    setShadowId(targetId)
    setShadowText('')
    const t = createLiveTranscriber({
      onText: (f, i) => setShadowText([f, i].filter(Boolean).join(' ')),
      onEnd: () => setShadowId(null),
    })
    transcriberRef.current = t
    t.start()
  }

  const wpmIdeal =
    activeSession && activeSession.wpm >= 125 && activeSession.wpm <= 155

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <AiCopilotOrb state={analyzing || roleplayBusy ? 'loading' : 'idle'} size={34} />
          <div className="inline-flex rounded-lg p-0.5 text-xs" style={{ background: 'var(--card-muted)' }}>
            {(['practice', 'vlog', 'text'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSource(s)}
                className="rounded-md px-3 py-1.5 font-medium transition-colors"
                style={
                  source === s
                    ? { background: 'var(--btn-primary)', color: '#fff' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {s === 'practice' ? 'Speak Live' : s === 'vlog' ? 'From Vlog' : 'Paste / Write'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
            <input
              type="checkbox"
              checked={teluguTips}
              onChange={(e) => onToggleTeluguTips(e.target.checked)}
              className="h-3.5 w-3.5 accent-indigo-500"
            />
            Telugu context tips
          </label>
          <div className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px]" style={{ borderColor: 'var(--border)' }}>
            <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
            {([0.85, 1] as const).map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setTtsSpeed(spd)}
                className="rounded px-1.5 py-0.5 font-mono"
                style={
                  ttsSpeed === spd
                    ? { background: 'var(--accent-soft)', color: 'var(--accent-from)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {spd}×
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Practice Topic Pack Selector */}
      {source === 'practice' && (
        <div className="glass-card space-y-3 rounded-2xl p-5">
          <div className="flex flex-wrap gap-1.5">
            {TOPIC_PACKS.map((tp) => (
              <button
                key={tp.id}
                type="button"
                onClick={() => setSelectedTopicId(tp.id)}
                className="rounded-full border px-2.5 py-1 text-[11px] font-medium"
                style={
                  tp.id === selectedTopicId
                    ? { background: 'var(--accent-soft)', borderColor: 'var(--accent-border)', color: 'var(--accent-from)' }
                    : { borderColor: 'var(--border)', color: 'var(--text-secondary)' }
                }
              >
                {tp.title}
              </button>
            ))}
          </div>

          <div className="rounded-xl border p-4" style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}>
            <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-from)' }}>
              {topicPack.category}
            </p>
            <p className="mt-1 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
              {topicPack.prompt}
            </p>
            <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-4">
              {Object.entries(topicPack.prepHint).map(([k, v]) => (
                <div key={k} className="rounded-lg border p-2" style={{ borderColor: 'var(--border)', background: 'var(--card)' }}>
                  <span className="font-mono font-bold uppercase" style={{ color: 'var(--accent-to)' }}>{k}</span>
                  <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>{v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* From Vlog Picker */}
      {source === 'vlog' && vlogs.length > 0 && (
        <div className="glass-card flex flex-wrap items-center gap-2 rounded-2xl p-4 text-xs">
          <span style={{ color: 'var(--text-muted)' }}>Pick Vlog:</span>
          {vlogs.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => {
                setTranscript(v.transcript)
                setDurationSec(v.durationSec || 60)
              }}
              className="rounded-lg border px-2.5 py-1 font-medium"
              style={{ borderColor: 'var(--border)', background: 'var(--card-muted)', color: 'var(--text-primary)' }}
            >
              {v.title} ({formatSecondsMMSS(v.durationSec)})
            </button>
          ))}
        </div>
      )}

      {/* Input / Recorder Area */}
      <div className="glass-card space-y-3 rounded-2xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleLivePractice}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold"
              style={{
                background: listening ? 'var(--danger-soft)' : 'var(--accent-soft)',
                borderColor: listening ? 'var(--danger)' : 'var(--accent-border)',
                color: listening ? 'var(--danger)' : 'var(--accent-from)',
              }}
            >
              {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
              {listening ? 'Stop Mic' : 'Speak Live'}
            </button>
            <label className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Duration (s):
              <input
                type="number"
                min={5}
                value={durationSec}
                onChange={(e) => setDurationSec(Math.max(0, Number(e.target.value) || 0))}
                className="w-16 rounded-md border px-2 py-1 font-mono text-xs"
                style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
            </label>
          </div>
          <span className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {liveAnalysis.wordCount} words · {liveAnalysis.wpm} WPM · {liveAnalysis.fillerCount} fillers
          </span>
        </div>

        <textarea
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          rows={4}
          placeholder="Speak live above, load a vlog transcript, or paste your English text here…"
          className="w-full resize-y rounded-xl border p-3.5 text-sm leading-relaxed focus:outline-none"
          style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {statusMsg ?? 'Mode: Text Only'}
          </span>
          <button
            type="button"
            disabled={analyzing}
            onClick={() => void handleAnalyze()}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-xs font-semibold disabled:opacity-50"
          >
            {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
            Coach My English
          </button>
        </div>
      </div>

      {/* 6-Dimension Scorecard & Diff Cards */}
      {activeSession && (
        <div className="space-y-5">
          <div className="glass-card space-y-4 rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeSession.topic} — Score: {activeSession.scores.overall}/100
                  {prevSession && (
                    <span
                      className="ml-2 font-mono text-xs font-semibold"
                      style={{
                        color:
                          activeSession.scores.overall >= prevSession.scores.overall
                            ? 'var(--positive)'
                            : 'var(--danger)',
                      }}
                    >
                      {activeSession.scores.overall >= prevSession.scores.overall ? '+' : ''}
                      {activeSession.scores.overall - prevSession.scores.overall} vs prev
                    </span>
                  )}
                </h3>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {activeSession.feedback.summary}
                </p>
              </div>
              <span
                className="rounded-full px-3 py-1 font-mono text-[11px] font-semibold"
                style={{
                  background: wpmIdeal ? 'var(--positive-soft)' : 'var(--warning-soft)',
                  color: wpmIdeal ? 'var(--positive)' : 'var(--warning)',
                }}
              >
                {activeSession.wpm} WPM (ideal 125–155)
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(['clarity', 'grammar', 'fluency', 'vocabulary', 'presence', 'structure'] as const).map((dim) => {
                const val = activeSession.scores[dim]
                return (
                  <div key={dim} className="space-y-1.5 rounded-xl border p-3" style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="capitalize" style={{ color: 'var(--text-muted)' }}>{dim}</span>
                      <span className="font-mono font-bold" style={{ color: 'var(--text-primary)' }}>{val}</span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full" style={{ background: 'var(--border)' }}>
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${val}%`,
                          background: val >= 80 ? 'var(--positive)' : val >= 65 ? 'var(--accent-from)' : 'var(--warning)',
                        }}
                      />
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Interactive Transcript Heatmap */}
            <div className="space-y-1.5 rounded-xl border p-4 text-sm leading-relaxed" style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}>
              <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Transcript Heatmap (fillers &amp; upgrades highlighted)
              </p>
              <p style={{ color: 'var(--text-primary)' }}>
                {highlightedSegments.map((seg, i) =>
                  seg.kind === 'filler' ? (
                    <mark
                      key={i}
                      title={`Filler word: ${seg.label}`}
                      className="rounded px-1 font-medium"
                      style={{ background: 'var(--warning-soft)', color: 'var(--warning)' }}
                    >
                      {seg.text}
                    </mark>
                  ) : seg.kind === 'issue' ? (
                    <span
                      key={i}
                      title={seg.label}
                      className="cursor-help underline decoration-2 underline-offset-4"
                      style={{ textDecorationColor: 'var(--danger)' }}
                    >
                      {seg.text}
                    </span>
                  ) : (
                    <span key={i}>{seg.text}</span>
                  ),
                )}
              </p>
            </div>
          </div>

          {/* 3-Level Upgrade Diff Cards */}
          <div className="space-y-3">
            {activeSession.feedback.upgrades.map((u) => (
              <div key={u.id} className="glass-card space-y-3 rounded-2xl p-5 text-xs">
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="rounded-xl border p-3" style={{ background: 'var(--danger-soft)', borderColor: 'var(--danger)' }}>
                    <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--danger)' }}>You Said</p>
                    <p className="mt-1" style={{ color: 'var(--text-primary)' }}>{u.youSaid}</p>
                  </div>
                  <div className="rounded-xl border p-3" style={{ background: 'var(--positive-soft)', borderColor: 'var(--positive)' }}>
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--positive)' }}>Natural Everyday</p>
                      <button type="button" onClick={() => speakText(u.naturalEveryday)} aria-label="Listen natural version">
                        <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--positive)' }} />
                      </button>
                    </div>
                    <p className="mt-1 font-medium" style={{ color: 'var(--text-primary)' }}>{u.naturalEveryday}</p>
                  </div>
                  <div className="rounded-xl border p-3" style={{ background: 'var(--accent-soft)', borderColor: 'var(--accent-border)' }}>
                    <div className="flex items-center justify-between">
                      <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--accent-from)' }}>Pro / Interview-Ready</p>
                      <button type="button" onClick={() => speakText(u.proReady)} aria-label="Listen pro version">
                        <Volume2 className="h-3.5 w-3.5" style={{ color: 'var(--accent-from)' }} />
                      </button>
                    </div>
                    <p className="mt-1 font-medium" style={{ color: 'var(--text-primary)' }}>{u.proReady}</p>
                  </div>
                </div>

                <p style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>Why:</strong> {u.why}
                </p>
                {teluguTips && u.teluguTip && (
                  <p className="rounded-lg border px-3 py-1.5 text-[11px]" style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--accent-to)' }}>
                    Telugu tip: {u.teluguTip}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleStartShadow(u.id)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                    style={{ borderColor: 'var(--border)', color: shadowId === u.id ? 'var(--danger)' : 'var(--text-primary)' }}
                  >
                    <RotateCcw className="h-3 w-3" />
                    {shadowId === u.id ? 'Stop Shadow' : 'Shadow & Re-record'}
                  </button>
                  <button
                    type="button"
                    disabled={savedIds.has(u.id)}
                    onClick={() => handleSaveUpgrade(u)}
                    className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium"
                    style={{
                      borderColor: 'var(--border)',
                      color: savedIds.has(u.id) ? 'var(--positive)' : 'var(--accent-from)',
                    }}
                  >
                    {savedIds.has(u.id) ? <Check className="h-3 w-3" /> : <BookmarkPlus className="h-3 w-3" />}
                    {savedIds.has(u.id) ? 'Saved' : 'Save to Word Bank'}
                  </button>
                  {shadowId === u.id && shadowText && (
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Heard: &ldquo;{shadowText}&rdquo;
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>

          {/* 1-Turn Roleplay Follow-Up */}
          {activeSession.feedback.roleplayFollowUp && (
            <div className="glass-card space-y-3 rounded-2xl p-5 text-xs">
              <p className="text-[10px] font-semibold uppercase tracking-wider" style={{ color: 'var(--accent-from)' }}>
                1-Turn Roleplay Follow-Up
              </p>
              <p className="text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                {activeSession.feedback.roleplayFollowUp}
              </p>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={roleplayReply}
                  onChange={(e) => setRoleplayReply(e.target.value)}
                  placeholder="Type your follow-up answer..."
                  className="min-w-[200px] flex-1 rounded-lg border px-3 py-2 text-xs"
                  style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
                />
                <button
                  type="button"
                  disabled={roleplayBusy || !roleplayReply.trim()}
                  onClick={() => void handleRoleplaySubmit()}
                  className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold disabled:opacity-50"
                >
                  {roleplayBusy ? 'Checking…' : 'Respond'}
                </button>
              </div>
              {roleplayFeedback && (
                <p className="rounded-lg border p-3 text-xs" style={{ background: 'var(--positive-soft)', borderColor: 'var(--positive)', color: 'var(--text-primary)' }}>
                  {roleplayFeedback}
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
