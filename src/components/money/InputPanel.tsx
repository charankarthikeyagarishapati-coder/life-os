import { useRef, useState } from 'react'
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Loader2,
  Lock,
  NotebookPen,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { SAMPLE_CSV, SAMPLE_DAILY_NOTE } from '../../data/moneyConstants'
import {
  MAX_PDF_SIZE_BYTES,
  extractBankPdfToCsv,
} from '../../utils/pdfStatementParser'

type InputTab = 'note' | 'csv'
type StatementMode = 'paste' | 'csv' | 'pdf'
type FileBadgeState = 'reading' | 'password' | 'ready' | 'review'

interface FeedbackState {
  tone: 'success' | 'warning' | 'error'
  message: string
}

interface InputPanelProps {
  defaultDate: string
  onDateChange: (date: string) => void
  onParseNote: (raw: string, date: string) => {
    added: number
    expenses: number
    udhaar: number
    unparsed: number
  }
  onImportCsv: (raw: string, defaultDate: string) => {
    added: number
    expenses: number
    udhaar: number
    unparsed: number
  }
  onPreviewCsv?: (raw: string, defaultDate: string) => void
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function detectStatementFileKind(file: File): 'pdf' | 'csv' | 'unknown' {
  const lowerName = file.name.toLowerCase()
  const mime = (file.type || '').toLowerCase()
  if (
    lowerName.endsWith('.pdf') ||
    mime === 'application/pdf' ||
    mime === 'application/x-pdf'
  ) {
    return 'pdf'
  }
  if (
    lowerName.endsWith('.csv') ||
    lowerName.endsWith('.txt') ||
    mime === 'text/csv' ||
    mime === 'application/csv' ||
    mime === 'text/plain' ||
    mime === 'application/vnd.ms-excel'
  ) {
    return 'csv'
  }
  // Fallback for Windows browsers sending empty/octet-stream MIME on valid extensions
  if (mime === '' || mime === 'binary/octet-stream' || mime === 'application/octet-stream') {
    if (lowerName.endsWith('.pdf')) return 'pdf'
    if (lowerName.endsWith('.csv')) return 'csv'
  }
  return 'unknown'
}

export function InputPanel({
  defaultDate,
  onDateChange,
  onParseNote,
  onImportCsv,
  onPreviewCsv,
}: InputPanelProps) {
  const [activeTab, setActiveTab] = useState<InputTab>('note')
  const [noteText, setNoteText] = useState('')
  const [feedback, setFeedback] = useState<FeedbackState | null>(null)
  const [dragActive, setDragActive] = useState(false)

  // Mutually exclusive Bank Statement upload/paste state
  const [statementMode, setStatementMode] = useState<StatementMode>('paste')
  const [csvText, setCsvText] = useState('')
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [parsedCsvText, setParsedCsvText] = useState<string>('')
  const [parsedRowCount, setParsedRowCount] = useState<number>(0)
  const [parsedPageCount, setParsedPageCount] = useState<number | null>(null)
  const [fileBadge, setFileBadge] = useState<FileBadgeState | null>(null)
  const [isParsing, setIsParsing] = useState(false)
  const [progressLabel, setProgressLabel] = useState<string | null>(null)

  // Diagnostic fallback when PDF has text (>=40 chars) but 0 structured rows
  const [extractedRawLines, setExtractedRawLines] = useState<string[]>([])
  const [showRawLines, setShowRawLines] = useState(false)

  // Password-protected PDF state (strictly in memory, never logged or persisted)
  const [needsPassword, setNeedsPassword] = useState(false)
  const [pdfPassword, setPdfPassword] = useState('')
  const [pdfPasswordError, setPdfPasswordError] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const pdfBytesRef = useRef<Uint8Array | null>(null)
  const parseRequestIdRef = useRef(0)

  const clearStatementState = (keepMode: StatementMode = 'paste') => {
    parseRequestIdRef.current += 1
    pdfBytesRef.current = null
    setStatementMode(keepMode)
    setSelectedFile(null)
    setParsedCsvText('')
    setParsedRowCount(0)
    setParsedPageCount(null)
    setFileBadge(null)
    setIsParsing(false)
    setProgressLabel(null)
    setExtractedRawLines([])
    setShowRawLines(false)
    setNeedsPassword(false)
    setPdfPassword('')
    setPdfPasswordError(null)
    setFeedback(null)
    if (keepMode === 'paste') {
      setCsvText('')
    }
  }

  const handleAnalyzeNote = () => {
    if (!noteText.trim()) {
      setFeedback({
        tone: 'warning',
        message: 'Paste a daily note first (or load the sample log).',
      })
      return
    }
    const result = onParseNote(noteText, defaultDate)
    if (result.added === 0) {
      setFeedback({
        tone: 'warning',
        message:
          'No valid transactions found. Try including amounts like "100 tiffin".',
      })
      return
    }
    const parts = [
      `Added ${result.added} ${result.added === 1 ? 'entry' : 'entries'}`,
      `(${result.expenses} expense${result.expenses === 1 ? '' : 's'}`,
      result.udhaar > 0 ? `, ${result.udhaar} Udhaar)` : ')',
    ]
    if (result.unparsed > 0) parts.push(`• ${result.unparsed} skipped`)
    setFeedback({
      tone: result.unparsed > 0 ? 'warning' : 'success',
      message: parts.join(' '),
    })
    setNoteText('')
  }

  const commitCsvPreview = (raw: string) => {
    if (onPreviewCsv) {
      onPreviewCsv(raw, defaultDate)
      return
    }
    const result = onImportCsv(raw, defaultDate)
    if (result.added === 0) {
      setFeedback({
        tone: 'warning',
        message:
          'Could not detect transactions. Check columns (date, description, amount).',
      })
      return
    }
    setFeedback({
      tone: result.unparsed > 0 ? 'warning' : 'success',
      message: `Imported ${result.added} transaction(s)`,
    })
    clearStatementState('paste')
  }

  const handlePreviewButtonClick = () => {
    if (isParsing) return

    // Never show the empty-input message when a file is already attached!
    if (statementMode === 'pdf' && selectedFile) {
      if (needsPassword) {
        setFeedback({
          tone: 'warning',
          message: `Enter the password above to unlock "${selectedFile.name}".`,
        })
        return
      }
      if (parsedCsvText.trim()) {
        commitCsvPreview(parsedCsvText)
        return
      }
      setFeedback({
        tone: 'warning',
        message:
          fileBadge === 'review'
            ? `"${selectedFile.name}" needs review — inspect the message or extracted lines above, or replace the file.`
            : `No structured rows ready from "${selectedFile.name}". Try replacing or unlocking the PDF.`,
      })
      return
    }

    const activeRaw = statementMode === 'csv' ? parsedCsvText || csvText : csvText
    if (!activeRaw.trim()) {
      if (selectedFile) {
        setFeedback({
          tone: 'warning',
          message: `"${selectedFile.name}" appears empty or could not be read. Try uploading another file.`,
        })
        return
      }
      setFeedback({
        tone: 'warning',
        message: 'Paste statement lines or upload a .csv / .pdf file first.',
      })
      return
    }

    commitCsvPreview(activeRaw)
  }

  const runPdfExtraction = async (
    file: File,
    requestId: number,
    password?: string,
  ) => {
    setIsParsing(true)
    setFileBadge('reading')
    setPdfPasswordError(null)
    setFeedback(null)
    setExtractedRawLines([])
    setShowRawLines(false)
    setProgressLabel('Reading PDF...')

    try {
      // Read raw bytes once so retries pass `.slice()` and never hit detached buffers
      if (!pdfBytesRef.current) {
        pdfBytesRef.current = new Uint8Array(await file.arrayBuffer())
      }
      if (parseRequestIdRef.current !== requestId) return

      const result = await extractBankPdfToCsv(file, {
        password,
        sourceBytes: pdfBytesRef.current,
        onProgress: ({ page, totalPages }) => {
          if (parseRequestIdRef.current === requestId) {
            setProgressLabel(`Reading PDF page ${page} of ${totalPages}...`)
          }
        },
      })

      if (parseRequestIdRef.current !== requestId) return

      if (result.pageCount) setParsedPageCount(result.pageCount)

      if (result.status === 'needs-password') {
        setNeedsPassword(true)
        setFileBadge('password')
        setPdfPasswordError(null)
        setProgressLabel(null)
        setFeedback({
          tone: 'warning',
          message: `"${file.name}" is password-protected. Enter the password above to unlock it.`,
        })
        return
      }

      if (result.status === 'wrong-password') {
        setNeedsPassword(true)
        setFileBadge('password')
        setProgressLabel(null)
        setPdfPasswordError('Incorrect password. Please try again.')
        return
      }

      if (result.status === 'invalid-pdf' || result.status === 'worker-error') {
        setNeedsPassword(false)
        setPdfPassword('')
        setFileBadge('review')
        setProgressLabel(null)
        setFeedback({
          tone: 'error',
          message: result.message ?? 'Could not open PDF file.',
        })
        return
      }

      if (result.status === 'scanned') {
        setNeedsPassword(false)
        setPdfPassword('')
        setFileBadge('review')
        setProgressLabel(null)
        setFeedback({
          tone: 'warning',
          message:
            result.message ??
            'This PDF looks scanned or image-based without selectable text. Download a digital text-based PDF or CSV from your bank portal.',
        })
        return
      }

      if (result.status === 'no-rows') {
        setNeedsPassword(false)
        setPdfPassword('')
        setFileBadge('review')
        setProgressLabel(null)
        setExtractedRawLines(result.rawLines ?? [])
        setShowRawLines(false)
        setFeedback({
          tone: 'warning',
          message:
            result.message ??
            'Text was read from the PDF, but no statement table rows were detected.',
        })
        return
      }

      if (result.status === 'error' || !result.csvText) {
        setNeedsPassword(false)
        setPdfPassword('')
        setFileBadge('review')
        setProgressLabel(null)
        setFeedback({
          tone: 'error',
          message: result.message ?? 'Could not read bank statement PDF.',
        })
        return
      }

      // Success! Wipe password from memory, store extracted CSV, and open Verify Import modal
      setNeedsPassword(false)
      setPdfPassword('')
      setParsedCsvText(result.csvText)
      setParsedRowCount(result.rowCount ?? 0)
      setFileBadge('ready')
      setProgressLabel(null)
      setFeedback({
        tone: 'success',
        message: `Extracted ${result.rowCount ?? 0} row(s) from ${result.pageCount ?? 1} PDF page(s).`,
      })

      if (onPreviewCsv) {
        onPreviewCsv(result.csvText, defaultDate)
      }
    } catch (err) {
      if (parseRequestIdRef.current !== requestId) return
      setFileBadge('review')
      setProgressLabel(null)
      setFeedback({
        tone: 'error',
        message:
          err instanceof Error
            ? `Failed to read PDF: ${err.message}`
            : 'Unexpected error while reading PDF.',
      })
    } finally {
      if (parseRequestIdRef.current === requestId) {
        setIsParsing(false)
      }
    }
  }

  /** Always accepts the File directly (never reads stale React state after setSelectedFile). */
  async function handleStatementFile(file: File) {
    const kind = detectStatementFileKind(file)
    const requestId = parseRequestIdRef.current + 1
    parseRequestIdRef.current = requestId

    // Reset previous mode/errors cleanly
    pdfBytesRef.current = null
    setCsvText('')
    setParsedCsvText('')
    setParsedRowCount(0)
    setParsedPageCount(null)
    setExtractedRawLines([])
    setShowRawLines(false)
    setNeedsPassword(false)
    setPdfPassword('')
    setPdfPasswordError(null)
    setFeedback(null)
    setProgressLabel(null)

    if (kind === 'unknown') {
      setStatementMode('paste')
      setSelectedFile(null)
      setFileBadge(null)
      setFeedback({
        tone: 'error',
        message: `Unsupported file "${file.name}". Please upload a .csv or .pdf bank statement.`,
      })
      return
    }

    setSelectedFile(file)
    setStatementMode(kind)

    if (kind === 'pdf') {
      if (file.size > MAX_PDF_SIZE_BYTES) {
        setFileBadge('review')
        setFeedback({
          tone: 'error',
          message: `PDF exceeds the 25 MB safety limit (${formatFileSize(file.size)}). Download a shorter date range from your bank portal.`,
        })
        return
      }
      await runPdfExtraction(file, requestId)
      return
    }

    // CSV mode: auto-parse immediately on select/drop
    setIsParsing(true)
    setFileBadge('reading')
    setProgressLabel(`Reading "${file.name}"...`)
    try {
      const content = await file.text()
      if (parseRequestIdRef.current !== requestId) return

      if (!content.trim()) {
        setFileBadge('review')
        setProgressLabel(null)
        setFeedback({
          tone: 'warning',
          message: `"${file.name}" is empty. Upload a bank statement CSV with transaction rows.`,
        })
        return
      }

      const lineCount = content.split(/\r?\n/).filter((l) => l.trim().length > 0).length
      setParsedCsvText(content)
      setCsvText(content)
      setParsedRowCount(Math.max(0, lineCount - 1))
      setFileBadge('ready')
      setProgressLabel(null)
      setFeedback({
        tone: 'success',
        message: `Loaded "${file.name}" (${Math.max(0, lineCount - 1)} row(s)). Opening preview…`,
      })
      if (onPreviewCsv) {
        onPreviewCsv(content, defaultDate)
      }
    } catch (err) {
      if (parseRequestIdRef.current !== requestId) return
      setFileBadge('review')
      setProgressLabel(null)
      setFeedback({
        tone: 'error',
        message: `Failed to read "${file.name}": ${err instanceof Error ? err.message : 'Unknown error'}`,
      })
    } finally {
      if (parseRequestIdRef.current === requestId) {
        setIsParsing(false)
      }
    }
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // Clear value AFTER capturing file so re-uploading the exact same file works every time
    event.currentTarget.value = ''
    if (file) {
      void handleStatementFile(file)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragActive(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      setActiveTab('csv')
      void handleStatementFile(file)
    }
  }

  const handleSendRawLinesToMapper = () => {
    const text = extractedRawLines.join('\n')
    setStatementMode('paste')
    setCsvText(text)
    setParsedCsvText(text)
    setFeedback({
      tone: 'warning',
      message: 'Raw extracted PDF lines loaded below. Edit or adjust columns, then click Preview & Import.',
    })
  }

  const badgeLabel =
    fileBadge === 'reading'
      ? progressLabel ?? 'Reading...'
      : fileBadge === 'password'
        ? 'Password Required'
        : fileBadge === 'ready'
          ? `Ready: ${parsedRowCount} row${parsedRowCount === 1 ? '' : 's'}`
          : 'Needs Review'

  const badgeClasses =
    fileBadge === 'reading'
      ? 'bg-emerald-500/15 text-emerald-300'
      : fileBadge === 'password'
        ? 'bg-amber-500/15 text-amber-200'
        : fileBadge === 'ready'
          ? 'bg-emerald-500/15 text-emerald-300'
          : 'bg-red-500/15 text-red-300'

  return (
    <section
      aria-label="Transaction input panel"
      className="relative overflow-hidden rounded-2xl border border-[#1e2634] bg-[#0d1118]"
    >
      {/* Header & Tabs */}
      <div className="flex flex-col gap-3 border-b border-[#1e2634] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="inline-flex rounded-xl border border-[#263042] bg-[#11161f] p-1">
          <button
            type="button"
            onClick={() => {
              setActiveTab('note')
              setFeedback(null)
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all sm:text-sm ${
              activeTab === 'note'
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <NotebookPen className="h-4 w-4" />
            Daily Note Parser
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('csv')
              setFeedback(null)
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-all sm:text-sm ${
              activeTab === 'csv'
                ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileSpreadsheet className="h-4 w-4" />
            Bank Statement (CSV / PDF)
          </button>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-400">
          <span>Default Date:</span>
          <input
            type="date"
            value={defaultDate}
            onChange={(e) => onDateChange(e.target.value)}
            className="rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-200 focus:border-emerald-500/50 focus:outline-none"
          />
        </label>
      </div>

      {/* Tab Content */}
      <div className="p-5">
        {activeTab === 'note' ? (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-slate-400">
                Write naturally with times, amounts (₹), shops, or Udhaar (e.g.,{' '}
                <span className="text-slate-200">borrowed 500 from Nani</span>,{' '}
                <span className="text-slate-200">lent 200 to Hari</span>).
              </p>
              <button
                type="button"
                onClick={() => {
                  setNoteText(SAMPLE_DAILY_NOTE)
                  setFeedback(null)
                }}
                className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
              >
                Load sample log
              </button>
            </div>

            <textarea
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              rows={3}
              placeholder={SAMPLE_DAILY_NOTE}
              className="w-full resize-y rounded-xl border border-[#263042] bg-[#11161f] px-4 py-3 text-sm leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
            />

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-h-[20px]">
                {feedback && (
                  <p
                    className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                      feedback.tone === 'success'
                        ? 'text-emerald-300'
                        : feedback.tone === 'error'
                          ? 'text-red-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {feedback.tone === 'success' ? (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    )}
                    {feedback.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleAnalyzeNote}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Sparkles className="h-4 w-4" />
                Analyze &amp; Add
              </button>
            </div>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragActive(true)
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className="space-y-3"
          >
            {/* Drop Zone + File Picker */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed px-4 py-3.5 transition-colors ${
                dragActive
                  ? 'border-emerald-400 bg-emerald-500/10'
                  : 'border-[#263042] bg-[#11161f]'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-200">
                  {isParsing ? (
                    <span className="inline-flex items-center gap-2 text-emerald-300">
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      {progressLabel ?? 'Reading statement...'}
                    </span>
                  ) : (
                    'Drop a bank statement (.csv or .pdf) here, or paste rows below'
                  )}
                </p>
                <p className="text-[11px] text-slate-400">
                  PDFs are parsed 100% locally in your browser — never uploaded (max 25 MB).
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    clearStatementState('paste')
                    setCsvText(SAMPLE_CSV)
                  }}
                  className="text-xs font-medium text-emerald-400 hover:text-emerald-300"
                >
                  Sample CSV
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.pdf,text/csv,application/pdf,application/x-pdf"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={isParsing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 disabled:opacity-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Upload CSV / PDF
                </button>
              </div>
            </div>

            {/* Selected File Status Chip */}
            {selectedFile && fileBadge && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#263042] bg-[#11161f] px-3.5 py-2.5 text-xs">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  {statementMode === 'pdf' ? (
                    <FileText className="h-4 w-4 shrink-0 text-emerald-400" />
                  ) : (
                    <FileSpreadsheet className="h-4 w-4 shrink-0 text-emerald-400" />
                  )}
                  <span className="max-w-[200px] truncate font-medium text-slate-100">
                    {selectedFile.name}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {formatFileSize(selectedFile.size)}
                    {parsedPageCount ? ` · ${parsedPageCount} page${parsedPageCount === 1 ? '' : 's'}` : ''}
                  </span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${badgeClasses}`}>
                    {fileBadge === 'reading' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                    {badgeLabel}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isParsing}
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
                  >
                    Replace
                  </button>
                  <button
                    type="button"
                    onClick={() => clearStatementState('paste')}
                    aria-label="Remove selected file"
                    className="inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#0d1118] px-2 py-1 text-[11px] text-slate-300 hover:text-white"
                  >
                    <X className="h-3 w-3" />
                    Remove
                  </button>
                </div>
              </div>
            )}

            {/* Inline Password Input (ONLY shown when PDF is encrypted) */}
            {statementMode === 'pdf' && selectedFile && needsPassword && (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  if (selectedFile && pdfPassword) {
                    const nextId = parseRequestIdRef.current + 1
                    parseRequestIdRef.current = nextId
                    void runPdfExtraction(selectedFile, nextId, pdfPassword)
                  }
                }}
                className="space-y-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5"
              >
                <p className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                  <Lock className="h-3.5 w-3.5" />
                  Password required to decrypt &ldquo;{selectedFile.name}&rdquo;
                </p>
                <p className="text-[11px] text-amber-100/80">
                  Decrypted strictly in browser memory — password is never saved or logged.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="password"
                    value={pdfPassword}
                    onChange={(e) => setPdfPassword(e.target.value)}
                    placeholder="Enter PDF password"
                    aria-label="PDF password"
                    className="min-w-[180px] flex-1 rounded-lg border border-amber-500/40 bg-[#0d1118] px-3 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={isParsing || !pdfPassword}
                    className="rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    {isParsing ? 'Unlocking…' : 'Unlock & Preview'}
                  </button>
                  <button
                    type="button"
                    onClick={() => clearStatementState('paste')}
                    className="rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
                {pdfPasswordError && (
                  <p className="text-xs font-semibold text-red-300">
                    {pdfPasswordError}
                  </p>
                )}
              </form>
            )}

            {/* Diagnostic Panel: text extracted (>=40 chars) but 0 structured rows detected */}
            {extractedRawLines.length > 0 && (
              <div className="space-y-2 rounded-xl border border-[#263042] bg-[#11161f] p-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowRawLines((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 font-medium text-slate-200 hover:text-white"
                  >
                    {showRawLines ? (
                      <ChevronDown className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5 text-amber-400" />
                    )}
                    Inspect extracted PDF lines (first {extractedRawLines.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleSendRawLinesToMapper}
                    className="text-[11px] font-medium text-emerald-400 hover:text-emerald-300"
                  >
                    Send raw lines to CSV/manual mapper
                  </button>
                </div>
                {showRawLines && (
                  <pre className="max-h-44 overflow-auto rounded-lg border border-[#1e2634] bg-[#0b0e14] p-2.5 font-mono text-[10px] leading-relaxed text-slate-300">
                    {extractedRawLines.join('\n')}
                  </pre>
                )}
              </div>
            )}

            {/* Paste Textarea (shown when not locked inside an active PDF file) */}
            {statementMode !== 'pdf' && (
              <textarea
                value={csvText}
                onChange={(e) => {
                  const next = e.target.value
                  setCsvText(next)
                  setParsedCsvText('')
                  if (statementMode !== 'paste') {
                    setStatementMode('paste')
                    setSelectedFile(null)
                    setFileBadge(null)
                  }
                  setFeedback(null)
                }}
                rows={4}
                placeholder={
                  'date,time,description,amount,type,notes\n2026-12-22,09:15,Hari Fuel Station,250,expense,Petrol'
                }
                className="w-full resize-y rounded-xl border border-[#263042] bg-[#11161f] px-4 py-3 font-mono text-xs leading-relaxed text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
              />
            )}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-h-[20px]">
                {feedback && (
                  <p
                    className={`inline-flex items-start gap-1.5 text-xs font-medium ${
                      feedback.tone === 'success'
                        ? 'text-emerald-300'
                        : feedback.tone === 'error'
                          ? 'text-red-300'
                          : 'text-amber-300'
                    }`}
                  >
                    {feedback.tone === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    )}
                    <span>{feedback.message}</span>
                  </p>
                )}
              </div>
              <button
                type="button"
                disabled={isParsing}
                onClick={handlePreviewButtonClick}
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
              >
                {isParsing ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Parsing…
                  </>
                ) : (
                  <>
                    <FileSpreadsheet className="h-4 w-4" />
                    Preview &amp; Import
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
