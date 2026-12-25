import { useEffect, useRef, useState } from 'react'
import {
  CalendarPlus,
  Camera,
  CheckCircle2,
  HardDrive,
  Loader2,
  NotebookPen,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react'
import { getTodayISO } from '../../data/moneyConstants'
import { VLOG_PROMPTS } from '../../data/studioConstants'
import { analyzeDailyVlog } from '../../services/studioAiService'
import type { StudioVlog } from '../../types/studio'
import {
  createLiveTranscriber,
  extractVideoKeyframesAndAssets,
  getPreferredRecorderMime,
  isSpeechRecognitionSupported,
} from '../../utils/mediaProcessor'
import { formatSecondsMMSS } from '../../utils/studioHelpers'
import {
  deleteVlogBlob,
  formatBytesCompact,
  getStorageUsageBytes,
  getVlogBlob,
  putVlogBlob,
} from '../../utils/vlogStorage'

interface VlogAnalyzerPanelProps {
  vlogs: StudioVlog[]
  onSaveVlogs: (next: StudioVlog[]) => void
  onSaveDiaryNote: (vlog: StudioVlog) => void
  onAddActionToPlanner: (text: string) => void
  onCoachFromVlog: (vlog: StudioVlog) => void
  openRecorderNonce?: number
}

const TIMER_CHOICES = [
  { label: '30s', sec: 30 },
  { label: '60s', sec: 60 },
  { label: '2m', sec: 120 },
  { label: 'Free', sec: 0 },
]

export function VlogAnalyzerPanel({
  vlogs,
  onSaveVlogs,
  onSaveDiaryNote,
  onAddActionToPlanner,
  onCoachFromVlog,
  openRecorderNonce = 0,
}: VlogAnalyzerPanelProps) {
  const [selectedVlogId, setSelectedVlogId] = useState<string>(vlogs[0]?.id ?? '')
  const [videoUrl, setVideoUrl] = useState<string | null>(null)
  const [storageBytes, setStorageBytes] = useState(0)
  const [processingStep, setProcessingStep] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [handledNonce, setHandledNonce] = useState(0)

  // In-app Recorder Modal state
  const [recorderOpen, setRecorderOpen] = useState(false)
  const [isRecording, setIsRecording] = useState(false)
  const [timerSec, setTimerSec] = useState(60)
  const [elapsedSec, setElapsedSec] = useState(0)
  const [promptIdx, setPromptIdx] = useState(0)
  const [liveTranscript, setLiveTranscript] = useState('')
  const [titleDraft, setTitleDraft] = useState('')

  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewVideoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const transcriberRef = useRef<{ start: () => boolean; stop: () => void } | null>(null)
  const cancelRef = useRef(false)

  const activeVlog = vlogs.find((v) => v.id === selectedVlogId) ?? vlogs[0] ?? null

  if (openRecorderNonce > 0 && openRecorderNonce !== handledNonce) {
    setHandledNonce(openRecorderNonce)
    setRecorderOpen(true)
  }

  // Refresh IndexedDB usage
  useEffect(() => {
    void getStorageUsageBytes().then(setStorageBytes)
  }, [vlogs.length])

  // Load selected vlog Blob cleanly & ALWAYS revoke object URLs on switch/unmount
  useEffect(() => {
    let mounted = true
    let createdUrl: string | null = null
    const id = activeVlog?.id
    if (!id || !activeVlog.hasLocalBlob) {
      return
    }
    void getVlogBlob(id).then((blob) => {
      if (!mounted) return
      if (blob) {
        createdUrl = URL.createObjectURL(blob)
        setVideoUrl(createdUrl)
      } else {
        setVideoUrl(null)
      }
    }).catch(() => {
      if (mounted) setVideoUrl(null)
    })

    return () => {
      mounted = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [activeVlog?.id, activeVlog?.hasLocalBlob])

  // Recording elapsed timer
  useEffect(() => {
    if (!isRecording) return
    const id = window.setInterval(() => {
      setElapsedSec((prev) => {
        const next = prev + 1
        if (timerSec > 0 && next >= timerSec) {
          recorderRef.current?.stop()
        }
        return next
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [isRecording, timerSec])

  const stopCameraStream = () => {
    transcriberRef.current?.stop()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (previewVideoRef.current) previewVideoRef.current.srcObject = null
  }

  const processVlogBlob = async (blob: Blob, title: string, transcriptSeed: string, durationHint: number) => {
    cancelRef.current = false
    setErrorMsg(null)
    try {
      setProcessingStep('Extracting keyframes (≤ 480px JPEG)...')
      const assets = await extractVideoKeyframesAndAssets(blob, 6)
      if (cancelRef.current) return

      const vlogId = `vlog-${Date.now()}`
      setProcessingStep('Saving video locally to IndexedDB...')
      let savedLocal = false
      try {
        await putVlogBlob(vlogId, blob)
        savedLocal = true
      } catch (storageErr) {
        setErrorMsg(storageErr instanceof Error ? storageErr.message : 'Local video storage failed.')
      }

      if (cancelRef.current) return
      setProcessingStep(`Analyzing speech & presence (${assets.payloadMode} · ${formatBytesCompact(assets.payloadBytes)})...`)
      const result = await analyzeDailyVlog({
        title: title || `Daily Vlog — ${getTodayISO()}`,
        transcript: transcriptSeed,
        durationSec: assets.durationSec || durationHint || 1,
        keyframes: assets.keyframes,
        audioBase64: assets.audioBase64,
        audioMimeType: assets.audioMimeType,
        payloadMode: assets.payloadMode,
        payloadBytes: assets.payloadBytes,
      })
      if (cancelRef.current) return

      const created: StudioVlog = {
        id: vlogId,
        title: title || `Daily Vlog — ${getTodayISO()}`,
        recordedDate: getTodayISO(),
        durationSec: assets.durationSec || durationHint || 0,
        transcript: result.transcript,
        analysis: result.analysis,
        thumbnails: assets.keyframes,
        mood: 4,
        storageMode: 'local_idb',
        hasLocalBlob: savedLocal,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }

      onSaveVlogs([created, ...vlogs])
      setSelectedVlogId(created.id)
      setProcessingStep(null)
      if (result.errorMessage) {
        setErrorMsg(`Used local summary (${result.errorMessage})`)
      }
    } catch (err) {
      setProcessingStep(null)
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process vlog.')
    }
  }

  const handleStartRecording = async () => {
    setErrorMsg(null)
    setLiveTranscript('')
    setElapsedSec(0)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true })
      streamRef.current = stream
      if (previewVideoRef.current) {
        previewVideoRef.current.srcObject = stream
      }
      chunksRef.current = []
      const mime = getPreferredRecorderMime(true)
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 650_000 } : undefined)
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data)
      }
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime || 'video/webm' })
        stopCameraStream()
        setIsRecording(false)
        setRecorderOpen(false)
        void processVlogBlob(blob, titleDraft, liveTranscript, elapsedSec)
      }
      recorderRef.current = rec
      rec.start(1000)
      setIsRecording(true)

      if (isSpeechRecognitionSupported()) {
        const t = createLiveTranscriber({
          onText: (finalText, interim) => setLiveTranscript([finalText, interim].filter(Boolean).join(' ')),
        })
        transcriberRef.current = t
        t.start()
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? `Camera/Mic permission error: ${err.message}`
          : 'Could not access camera or microphone.',
      )
    }
  }

  const handleStopRecording = () => {
    recorderRef.current?.stop()
  }

  const handleUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.currentTarget.value = ''
    if (!file) return
    void processVlogBlob(file, file.name.replace(/\.[^.]+$/, ''), '', 0)
  }

  const handleDeleteBlobOnly = async (vlog: StudioVlog) => {
    await deleteVlogBlob(vlog.id)
    onSaveVlogs(
      vlogs.map((v) => (v.id === vlog.id ? { ...v, hasLocalBlob: false } : v)),
    )
    if (selectedVlogId === vlog.id) setVideoUrl(null)
    setStorageBytes(await getStorageUsageBytes())
  }

  const jumpToTimestamp = (sec: number) => {
    if (playerRef.current) {
      playerRef.current.currentTime = sec
      void playerRef.current.play().catch(() => {})
    }
  }

  return (
    <div className="space-y-5">
      {/* Top Toolbar */}
      <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setRecorderOpen(true)}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
          >
            <Camera className="h-3.5 w-3.5" />
            Record Vlog
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".mp4,.webm,.mov,.mkv,video/*"
            onChange={handleUploadFile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-medium"
            style={{
              background: 'var(--card-muted)',
              borderColor: 'var(--border)',
              color: 'var(--text-primary)',
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            Upload Video
          </button>
        </div>

        <span
          className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px]"
          style={{
            background: 'var(--card-muted)',
            borderColor: 'var(--border)',
            color: 'var(--text-secondary)',
          }}
        >
          <HardDrive className="h-3.5 w-3.5" style={{ color: 'var(--accent-to)' }} />
          On-Device Video Vault: {formatBytesCompact(storageBytes)}
        </span>
      </div>

      {/* Live Stepper */}
      {processingStep && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-xs"
          style={{
            background: 'var(--accent-soft)',
            borderColor: 'var(--accent-border)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Loader2 className="h-4 w-4 animate-spin" style={{ color: 'var(--accent-from)' }} />
            {processingStep}
          </span>
          <button
            type="button"
            onClick={() => {
              cancelRef.current = true
              setProcessingStep(null)
            }}
            className="rounded-md px-2 py-0.5 text-[11px] font-medium"
            style={{ background: 'var(--card)', color: 'var(--text-secondary)' }}
          >
            Cancel
          </button>
        </div>
      )}

      {errorMsg && (
        <p className="rounded-xl border px-4 py-2.5 text-xs font-medium" style={{ background: 'var(--warning-soft)', borderColor: 'var(--warning)', color: 'var(--warning)' }}>
          {errorMsg}
        </p>
      )}

      {/* Active Vlog Player + AI Breakdown */}
      {activeVlog ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="glass-card space-y-4 rounded-2xl p-4 lg:col-span-6">
            <div className="overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border)', background: '#07090F' }}>
              {videoUrl && activeVlog.hasLocalBlob ? (
                <video
                  ref={playerRef}
                  src={videoUrl}
                  controls
                  playsInline
                  className="aspect-video w-full object-cover"
                />
              ) : activeVlog.thumbnails[0] ? (
                <div className="relative aspect-video w-full">
                  <img
                    src={activeVlog.thumbnails[0]}
                    alt={activeVlog.title}
                    className="h-full w-full object-cover opacity-70"
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-xs font-medium text-white">
                    Video file deleted locally — AI report &amp; transcript preserved
                  </span>
                </div>
              ) : (
                <div className="flex aspect-video w-full items-center justify-center text-xs text-slate-400">
                  <Video className="mr-2 h-5 w-5" />
                  No video preview available
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeVlog.title}
                </h3>
                <p className="font-mono text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {activeVlog.recordedDate} · {formatSecondsMMSS(activeVlog.durationSec)} · Local IndexedDB
                </p>
              </div>
              {activeVlog.analysis && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold"
                  style={{ background: 'var(--accent-soft)', color: 'var(--accent-from)' }}
                >
                  {activeVlog.analysis.payloadMode}
                </span>
              )}
            </div>

            {/* Keyframe Strip */}
            {activeVlog.thumbnails.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {activeVlog.thumbnails.map((thumb, idx) => (
                  <img
                    key={idx}
                    src={thumb}
                    alt={`Frame ${idx + 1}`}
                    className="h-14 w-24 shrink-0 rounded-lg border object-cover"
                    style={{ borderColor: 'var(--border)' }}
                  />
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onCoachFromVlog(activeVlog)}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Coach My English From This Vlog →
              </button>
              <button
                type="button"
                onClick={() => onSaveDiaryNote(activeVlog)}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
                style={{ borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              >
                <NotebookPen className="h-3.5 w-3.5" />
                Save as Diary Note
              </button>
              {activeVlog.hasLocalBlob && (
                <button
                  type="button"
                  onClick={() => void handleDeleteBlobOnly(activeVlog)}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium"
                  style={{ borderColor: 'var(--border)', color: 'var(--danger)' }}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete video (keep notes)
                </button>
              )}
            </div>
          </div>

          <div className="glass-card space-y-4 rounded-2xl p-5 lg:col-span-6">
            {activeVlog.analysis ? (
              <>
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Executive Summary · Mood Arc: {activeVlog.analysis.moodArc}
                  </p>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {activeVlog.analysis.executiveSummary}
                  </p>
                </div>

                {/* Clickable Timeline Chapters */}
                {activeVlog.analysis.timeline.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Timeline Chapters
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {activeVlog.analysis.timeline.map((ch, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => jumpToTimestamp(ch.timeSec)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px]"
                          style={{
                            background: 'var(--card-muted)',
                            borderColor: 'var(--border)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span className="font-mono font-semibold" style={{ color: 'var(--accent-from)' }}>
                            {ch.timestamp}
                          </span>
                          <span>{ch.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Visual & Delivery Check */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {Object.entries(activeVlog.analysis.visualDeliveryCheck).map(([k, val]) => (
                    <div
                      key={k}
                      className="rounded-lg border p-2.5"
                      style={{ background: 'var(--card-muted)', borderColor: 'var(--border)' }}
                    >
                      <p className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                        {k}
                      </p>
                      <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {val}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Wins & Action Items */}
                {activeVlog.analysis.wins.length > 0 && (
                  <div className="space-y-1 text-xs">
                    <p className="font-semibold" style={{ color: 'var(--positive)' }}>
                      Key Wins
                    </p>
                    {activeVlog.analysis.wins.map((w, i) => (
                      <p key={i} className="flex items-start gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" style={{ color: 'var(--positive)' }} />
                        {w}
                      </p>
                    ))}
                  </div>
                )}

                {activeVlog.analysis.actionItems.length > 0 && (
                  <div className="space-y-1.5 border-t pt-3" style={{ borderColor: 'var(--border)' }}>
                    <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Auto-Extracted Tasks
                    </p>
                    {activeVlog.analysis.actionItems.map((act) => (
                      <div key={act.id} className="flex items-center justify-between gap-2 text-xs">
                        <span style={{ color: 'var(--text-secondary)' }}>{act.text}</span>
                        <button
                          type="button"
                          onClick={() => onAddActionToPlanner(act.text)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold"
                          style={{ background: 'var(--accent-soft)', color: 'var(--accent-from)' }}
                        >
                          <CalendarPlus className="h-3 w-3" />
                          Send to Day Planner
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                No AI breakdown available yet for this vlog.
              </p>
            )}
          </div>
        </div>
      ) : (
        <div
          className="glass-card flex flex-col items-center justify-center gap-3 rounded-2xl border-dashed px-6 py-12 text-center"
        >
          <Video className="h-8 w-8" style={{ color: 'var(--accent-from)' }} />
          <p className="font-display text-base font-semibold" style={{ color: 'var(--text-primary)' }}>
            Your Daily Vlog Vault is empty
          </p>
          <p className="max-w-md text-xs" style={{ color: 'var(--text-muted)' }}>
            Record a 60-second reflection or upload an MP4/WebM video. Videos stay private on-device in IndexedDB — only compressed keyframes &amp; speech summary go to AI.
          </p>
        </div>
      )}

      {/* Vault Grid */}
      {vlogs.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {vlogs.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setSelectedVlogId(v.id)}
              className="glass-card overflow-hidden rounded-xl text-left transition-transform hover:-translate-y-0.5"
              style={{
                borderColor: activeVlog?.id === v.id ? 'var(--accent-border)' : 'var(--border)',
              }}
            >
              <div className="aspect-video w-full overflow-hidden bg-slate-900">
                {v.thumbnails[0] ? (
                  <img src={v.thumbnails[0]} alt={v.title} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full items-center justify-center text-slate-500">
                    <Video className="h-5 w-5" />
                  </div>
                )}
              </div>
              <div className="space-y-1 p-3">
                <p className="truncate text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {v.title}
                </p>
                <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  <span className="font-mono">{v.recordedDate} · {formatSecondsMMSS(v.durationSec)}</span>
                  <span>{v.hasLocalBlob ? 'Local IDB' : 'Report Only'}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* In-App Recorder Modal */}
      {recorderOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div className="glass-elevated w-full max-w-2xl space-y-4 rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Record Daily Vlog
              </h3>
              <button
                type="button"
                onClick={() => {
                  if (isRecording) handleStopRecording()
                  stopCameraStream()
                  setRecorderOpen(false)
                }}
                aria-label="Close recorder"
              >
                <X className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
              </button>
            </div>

            <div className="relative overflow-hidden rounded-xl border bg-black" style={{ borderColor: 'var(--border)' }}>
              <video ref={previewVideoRef} autoPlay muted playsInline className="aspect-video w-full object-cover" />
              {/* Framing Grid */}
              <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-25">
                {Array.from({ length: 9 }).map((_, i) => (
                  <div key={i} className="border border-white/40" />
                ))}
              </div>
              <div className="absolute inset-x-3 bottom-3 rounded-lg bg-black/65 px-3 py-2 text-xs text-white backdrop-blur-sm">
                <p className="font-medium text-cyan-200">Prompt: {VLOG_PROMPTS[promptIdx]}</p>
                {liveTranscript && (
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-200">{liveTranscript}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                placeholder="Optional vlog title..."
                className="min-w-[180px] flex-1 rounded-lg border px-3 py-1.5 text-xs"
                style={{ background: 'var(--card-muted)', borderColor: 'var(--border)', color: 'var(--text-primary)' }}
              />
              <div className="flex items-center gap-1 rounded-lg p-0.5" style={{ background: 'var(--card-muted)' }}>
                {TIMER_CHOICES.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    disabled={isRecording}
                    onClick={() => setTimerSec(c.sec)}
                    className="rounded-md px-2 py-1 text-[11px] font-medium"
                    style={timerSec === c.sec ? { background: 'var(--btn-primary)', color: '#fff' } : { color: 'var(--text-secondary)' }}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setPromptIdx((i) => (i + 1) % VLOG_PROMPTS.length)}
                className="text-xs font-medium"
                style={{ color: 'var(--accent-from)' }}
              >
                Next reflection prompt
              </button>
              <div className="flex items-center gap-3">
                <span className="font-mono text-xs font-semibold" style={{ color: isRecording ? 'var(--danger)' : 'var(--text-muted)' }}>
                  {formatSecondsMMSS(elapsedSec)}{timerSec > 0 ? ` / ${formatSecondsMMSS(timerSec)}` : ''}
                </span>
                {isRecording ? (
                  <button
                    type="button"
                    onClick={handleStopRecording}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Square className="h-3.5 w-3.5" />
                    Stop &amp; Analyze
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleStartRecording()}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Start Recording
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
