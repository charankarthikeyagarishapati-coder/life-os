import type { StudioAnalysisPayloadMode } from '../types/studio'

/** Safe ceiling for JSON payload sent through Vercel serverless `/api/gemini` (~4.5 MB limit). */
export const MAX_GEMINI_MEDIA_BYTES = 3 * 1024 * 1024 // 3.0 MB

export interface ExtractedVideoAssets {
  durationSec: number
  keyframes: string[] // small compressed JPEG data URLs (<= 480px)
  totalKeyframeBytes: number
  audioBase64?: string
  audioMimeType?: string
  payloadMode: StudioAnalysisPayloadMode
  payloadBytes: number
}

interface SpeechRecognitionAlternativeLike {
  transcript: string
}
interface SpeechRecognitionResultLike {
  isFinal: boolean
  length: number
  [index: number]: SpeechRecognitionAlternativeLike
}
interface SpeechRecognitionEventLike {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultLike
  }
}
interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((e: SpeechRecognitionEventLike) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  stop(): void
}

type SpeechCtor = new () => SpeechRecognitionLike

function getSpeechRecognitionCtor(): SpeechCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as {
    SpeechRecognition?: SpeechCtor
    webkitSpeechRecognition?: SpeechCtor
  }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null
}

export function createLiveTranscriber(options: {
  lang?: string
  onText: (finalText: string, interimText: string) => void
  onError?: (errMsg: string) => void
  onEnd?: () => void
}): { start: () => boolean; stop: () => void } {
  const Ctor = getSpeechRecognitionCtor()
  if (!Ctor) {
    return { start: () => false, stop: () => {} }
  }

  let finalAccum = ''
  let rec: SpeechRecognitionLike | null = null

  return {
    start: () => {
      try {
        rec = new Ctor()
        rec.continuous = true
        rec.interimResults = true
        rec.lang = options.lang ?? 'en-IN'
        rec.onresult = (event) => {
          let interim = ''
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const res = event.results[i]
            const chunk = res[0]?.transcript ?? ''
            if (res.isFinal) {
              finalAccum += (finalAccum ? ' ' : '') + chunk.trim()
            } else {
              interim += chunk
            }
          }
          options.onText(finalAccum.trim(), interim.trim())
        }
        rec.onerror = (e) => {
          options.onError?.(e.error || 'Speech recognition error')
        }
        rec.onend = () => {
          options.onEnd?.()
        }
        rec.start()
        return true
      } catch {
        return false
      }
    },
    stop: () => {
      try {
        rec?.stop()
      } catch {
        // Ignore stop errors
      }
      rec = null
    },
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const idx = result.indexOf(',')
      resolve(idx >= 0 ? result.slice(idx + 1) : result)
    }
    reader.onerror = () => reject(reader.error ?? new Error('Failed to encode media blob.'))
    reader.readAsDataURL(blob)
  })
}

/**
 * Loads a video Blob locally via `<video>` + `<canvas>` and extracts 6–8 compressed
 * JPEG keyframes (max width 480px, quality 0.62) staying well under ~400 KB total.
 */
export async function extractVideoKeyframesAndAssets(
  blob: Blob,
  targetFrames = 6,
  audioBlob?: Blob | null,
): Promise<ExtractedVideoAssets> {
  const objectUrl = URL.createObjectURL(blob)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  video.src = objectUrl

  const keyframes: string[] = []
  let totalKeyframeBytes = 0
  let durationSec = 0

  try {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error('Timed out reading video metadata.')), 10_000)
      video.onloadedmetadata = () => {
        window.clearTimeout(timer)
        resolve()
      }
      video.onerror = () => {
        window.clearTimeout(timer)
        reject(new Error('Could not decode video file in browser.'))
      }
    })

    durationSec =
      Number.isFinite(video.duration) && video.duration > 0
        ? Math.round(video.duration)
        : 0

    const canvas = document.createElement('canvas')
    const maxW = 480
    const vw = video.videoWidth || 640
    const vh = video.videoHeight || 360
    const scale = Math.min(1, maxW / vw)
    canvas.width = Math.max(160, Math.round(vw * scale))
    canvas.height = Math.max(90, Math.round(vh * scale))
    const ctx = canvas.getContext('2d')

    if (ctx && durationSec > 0) {
      const count = Math.max(1, Math.min(8, targetFrames))
      for (let i = 0; i < count; i++) {
        const ratio = count === 1 ? 0.25 : i / (count - 1)
        const targetTime = Math.min(
          Math.max(0.1, durationSec * ratio * 0.96),
          Math.max(0.1, durationSec - 0.1),
        )
        await new Promise<void>((resolve) => {
          const onSeeked = () => {
            video.removeEventListener('seeked', onSeeked)
            resolve()
          }
          video.addEventListener('seeked', onSeeked)
          video.currentTime = targetTime
          window.setTimeout(() => {
            video.removeEventListener('seeked', onSeeked)
            resolve()
          }, 1500)
        })
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.62)
        keyframes.push(dataUrl)
        totalKeyframeBytes += Math.round((dataUrl.length * 3) / 4)
        if (totalKeyframeBytes > 420 * 1024) break
      }
    }
  } finally {
    video.src = ''
    URL.revokeObjectURL(objectUrl)
  }

  // Decide safe payload mode (< 3.0 MB ceiling for Vercel serverless)
  let audioBase64: string | undefined
  let audioMimeType: string | undefined
  if (audioBlob && audioBlob.size > 0 && audioBlob.size + totalKeyframeBytes <= MAX_GEMINI_MEDIA_BYTES) {
    audioBase64 = await blobToBase64(audioBlob)
    audioMimeType = audioBlob.type || 'audio/webm'
  } else if (blob.type.startsWith('audio/') && blob.size + totalKeyframeBytes <= MAX_GEMINI_MEDIA_BYTES) {
    audioBase64 = await blobToBase64(blob)
    audioMimeType = blob.type
  }

  const audioBytes = audioBase64 ? Math.round((audioBase64.length * 3) / 4) : 0
  const payloadBytes = totalKeyframeBytes + audioBytes
  const payloadMode: StudioAnalysisPayloadMode =
    audioBase64 && keyframes.length > 0
      ? 'Audio + Vision'
      : keyframes.length > 0
        ? 'Transcript + Vision'
        : 'Text Only'

  return {
    durationSec,
    keyframes,
    totalKeyframeBytes,
    audioBase64,
    audioMimeType,
    payloadMode,
    payloadBytes,
  }
}

export function getPreferredRecorderMime(isVideo: boolean): string {
  if (typeof MediaRecorder === 'undefined') return ''
  const candidates = isVideo
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4']
    : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4']
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
}
