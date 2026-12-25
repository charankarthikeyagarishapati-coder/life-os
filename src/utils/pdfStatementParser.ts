import { escapeCsvField } from './moneyReportUtils'

export const MAX_PDF_SIZE_BYTES = 25 * 1024 * 1024 // 25 MB
export const PDF_WORKER_PUBLIC_URL = '/pdf.worker.min.mjs'

export interface PdfTextToken {
  str: string
  x: number
  y: number
  width?: number
  height?: number
}

export interface PdfExtractionResult {
  status:
    | 'ok'
    | 'needs-password'
    | 'wrong-password'
    | 'scanned'
    | 'no-rows'
    | 'invalid-pdf'
    | 'worker-error'
    | 'error'
  csvText?: string
  rowCount?: number
  pageCount?: number
  rawLines?: string[]
  nonWhitespaceChars?: number
  message?: string
}

export interface PdfExtractionOptions {
  password?: string
  /** Pre-read bytes so retries never hit detached ArrayBuffers after worker transfer. */
  sourceBytes?: Uint8Array
  onProgress?: (info: { page: number; totalPages: number }) => void
}

const DATE_LINE_PATTERN =
  /^(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/\s](?:\d{1,2}|[A-Za-z]{3})[A-Za-z]*[-/\s]\d{2,4})\b/

const SKIP_BOILERPLATE_PATTERN =
  /\b(?:page\s+\d+\s*(?:of|\/)\s*\d+|statement\s+of\s+account|account\s+number|account\s+summary|ifsc\s*:|micr\s*:|branch\s+code|computer\s+generated\s+statement|disclaimer|registered\s+office|opening\s+balance|closing\s+balance|brought\s+forward|carried\s+forward|grand\s+total|this\s+is\s+a\s+system\s+generated|subject\s+to\s+verification)\b/i

const AMOUNT_TOKEN_PATTERN =
  /^(?:₹|rs\.?|inr)?\s*-?[\d,]+(?:\.\d{1,2})?\s*(?:dr|cr)?$/i

const DR_CR_TOKEN_PATTERN = /^(?:dr|cr|debit|credit)$/i

/** Checks the first 5 bytes equal `%PDF-` (0x25 0x50 0x44 0x46 0x2D). */
export function hasPdfMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 5) return false
  return (
    bytes[0] === 0x25 && // %
    bytes[1] === 0x50 && // P
    bytes[2] === 0x44 && // D
    bytes[3] === 0x46 && // F
    bytes[4] === 0x2d // -
  )
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid]
}

/**
 * Computes adaptive Y-tolerance from median token height on a page:
 * `clamp(medianHeight * 0.55, 2, 6)`, defaulting to `3` when heights are absent.
 */
export function computeAdaptiveYTolerance(tokens: PdfTextToken[]): number {
  const heights = tokens
    .map((t) => (typeof t.height === 'number' ? Math.abs(t.height) : 0))
    .filter((h) => h > 0.5 && h < 48)
  if (heights.length === 0) return 3
  const med = median(heights)
  return Math.min(6, Math.max(2, med * 0.55))
}

function groupTokensIntoRows(
  tokens: PdfTextToken[],
  yTolerance: number,
): Array<{ y: number; tokens: PdfTextToken[] }> {
  const cleaned = tokens
    .map((t) => ({ ...t, str: t.str.trim() }))
    .filter((t) => t.str.length > 0)

  // PDF Y coordinates run bottom-to-top, so sort descending by Y
  cleaned.sort((a, b) => b.y - a.y || a.x - b.x)

  const rows: Array<{ y: number; tokens: PdfTextToken[] }> = []
  for (const token of cleaned) {
    const existing = rows.find((r) => Math.abs(r.y - token.y) <= yTolerance)
    if (existing) {
      existing.tokens.push(token)
    } else {
      rows.push({ y: token.y, tokens: [token] })
    }
  }

  for (const row of rows) {
    row.tokens.sort((a, b) => a.x - b.x)
  }
  return rows
}

function isHeaderRow(tokens: PdfTextToken[]): boolean {
  const joined = tokens
    .map((t) => t.str)
    .join(' ')
    .toLowerCase()
  let hits = 0
  if (joined.includes('date')) hits += 1
  if (
    joined.includes('remarks') ||
    joined.includes('narration') ||
    joined.includes('particulars') ||
    joined.includes('description') ||
    joined.includes('details')
  ) {
    hits += 1
  }
  if (joined.includes('debit') || joined.includes('withdrawal')) hits += 1
  if (joined.includes('credit') || joined.includes('deposit')) hits += 1
  if (joined.includes('amount')) hits += 1
  if (joined.includes('dr/cr') || joined.includes('cr/dr') || /\btype\b/.test(joined)) {
    hits += 1
  }
  if (joined.includes('balance')) hits += 1
  return hits >= 3
}

interface ColumnBounds {
  name: string
  leftX: number
  rightX: number
  centerX: number
  minX: number
  maxX: number
  isNumericCol: boolean
}

const STANDALONE_HEADER_WORD =
  /^(?:date|remarks|narration|particulars|description|debit|credit|balance|withdrawal|deposit|amount|dr\/cr|cr\/dr|type|chq|ref|utr)$/i

const NUMERIC_HEADER_PATTERN =
  /debit|withdrawal|credit|deposit|balance|amount/i

function buildColumnBounds(headerTokens: PdfTextToken[]): {
  headers: string[]
  bounds: ColumnBounds[]
} {
  const sorted = [...headerTokens].sort((a, b) => a.x - b.x)
  const merged: Array<{ name: string; leftX: number; rightX: number }> = []

  for (const tok of sorted) {
    const tokWidth = typeof tok.width === 'number' && tok.width > 0 ? tok.width : tok.str.length * 4.5
    const tokRight = tok.x + tokWidth
    const prev = merged[merged.length - 1]
    const gap = prev ? tok.x - prev.rightX : Infinity
    const combine =
      prev &&
      gap < 18 &&
      !STANDALONE_HEADER_WORD.test(tok.str)
    if (combine && prev) {
      prev.name = `${prev.name} ${tok.str}`.trim()
      prev.rightX = Math.max(prev.rightX, tokRight)
    } else {
      merged.push({
        name: tok.str,
        leftX: tok.x,
        rightX: tokRight,
      })
    }
  }

  const centers = merged.map((col) => (col.leftX + col.rightX) / 2)
  const bounds: ColumnBounds[] = merged.map((col, i) => {
    const prevEdge = i > 0 ? merged[i - 1].rightX : -Infinity
    const nextEdge = i < merged.length - 1 ? merged[i + 1].leftX : Infinity
    const minX = prevEdge === -Infinity ? -Infinity : (prevEdge + col.leftX) / 2
    const maxX = nextEdge === Infinity ? Infinity : (col.rightX + nextEdge) / 2
    return {
      name: col.name,
      leftX: col.leftX,
      rightX: col.rightX,
      centerX: centers[i],
      minX,
      maxX,
      isNumericCol: NUMERIC_HEADER_PATTERN.test(col.name),
    }
  })

  return { headers: merged.map((m) => m.name), bounds }
}

/**
 * Matches a token to the best column boundary.
 * Compares right-aligned numeric tokens by their right edge (`x + width`)
 * and text tokens by their left edge (`x`).
 */
function assignTokenColumn(tok: PdfTextToken, bounds: ColumnBounds[]): number {
  const isNumeric = AMOUNT_TOKEN_PATTERN.test(tok.str.trim())
  const width =
    typeof tok.width === 'number' && tok.width > 0
      ? tok.width
      : 0
  const anchorX = isNumeric && width > 0 ? tok.x + width : tok.x

  // Prefer direct [minX, maxX) hit
  const exactIdx = bounds.findIndex((b) => anchorX >= b.minX && anchorX < b.maxX)
  if (exactIdx >= 0) return exactIdx

  // Fallback to closest column edge (rightX for numeric cols, leftX for text cols)
  let bestIdx = 0
  let bestDist = Infinity
  for (let i = 0; i < bounds.length; i++) {
    const b = bounds[i]
    const target = isNumeric && b.isNumericCol ? b.rightX : b.centerX
    const dist = Math.abs(anchorX - target)
    if (dist < bestDist) {
      bestDist = dist
      bestIdx = i
    }
  }
  return bestIdx
}

/**
 * Pure, testable multi-page PDF statement row reconstructor for Indian bank statements
 * (Union Bank, SBI, HDFC, ICICI, Axis, Kotak).
 * - Adaptive Y-tolerance per page: `clamp(medianHeight * 0.55, 2, 6)`
 * - Right-edge alignment for numeric Debit/Credit/Balance tokens
 * - Reuses column X-bounds across continuation pages without repeated headers
 * - Stitches multi-line wrapped narrations onto the previous transaction row
 * - Strips repeated page headers/footers/Opening/Closing Balance/Total rows
 */
export function reconstructStatementCsvFromItems(
  pages: PdfTextToken[][],
): {
  status: 'ok' | 'scanned' | 'no-rows'
  csvText: string
  rowCount: number
  nonWhitespaceChars: number
  rawLines: string[]
} {
  let nonWhitespaceChars = 0
  for (const page of pages) {
    for (const tok of page) {
      nonWhitespaceChars += tok.str.replace(/\s+/g, '').length
    }
  }

  if (nonWhitespaceChars < 40) {
    return {
      status: 'scanned',
      csvText: '',
      rowCount: 0,
      nonWhitespaceChars,
      rawLines: [],
    }
  }

  let headers: string[] | null = null
  let bounds: ColumnBounds[] | null = null
  const stitchedRecords: string[][] = []
  const rawLines: string[] = []
  let dateRowCount = 0

  for (const pageTokens of pages) {
    const yTol = computeAdaptiveYTolerance(pageTokens)
    const visualRows = groupTokensIntoRows(pageTokens, yTol)

    for (const row of visualRows) {
      const joined = row.tokens
        .map((t) => t.str)
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()

      if (!joined) continue
      if (rawLines.length < 20) rawLines.push(joined)

      // Detect table header row (set on first occurrence; skip repeated headers on page 2+)
      if (isHeaderRow(row.tokens)) {
        if (!headers) {
          const built = buildColumnBounds(row.tokens)
          headers = built.headers
          bounds = built.bounds
        }
        continue
      }

      if (SKIP_BOILERPLATE_PATTERN.test(joined)) {
        continue
      }

      // Reuse most recent header bounds across continuation pages
      if (!headers || !bounds) continue

      const bucketed = new Array<string>(headers.length).fill('')
      for (const tok of row.tokens) {
        const colIdx = assignTokenColumn(tok, bounds)
        bucketed[colIdx] = bucketed[colIdx]
          ? `${bucketed[colIdx]} ${tok.str}`
          : tok.str
      }

      const firstCell = (bucketed[0] ?? '').trim()
      const hasLeadingDate =
        DATE_LINE_PATTERN.test(firstCell) || DATE_LINE_PATTERN.test(joined)
      const hasAnyAmount = bucketed.some((cell, idx) => {
        if (idx === 0) return false
        const trimmed = cell.trim()
        return AMOUNT_TOKEN_PATTERN.test(trimmed) || DR_CR_TOKEN_PATTERN.test(trimmed)
      })

      if (hasLeadingDate) {
        dateRowCount += 1
        stitchedRecords.push(bucketed.map((c) => c.trim()))
      } else if (!hasAnyAmount && stitchedRecords.length > 0) {
        // Multi-line wrapped narration: stitch onto previous transaction's remarks/narration column
        const prev = stitchedRecords[stitchedRecords.length - 1]
        const remarkIdx = headers.findIndex((h) =>
          /remarks|narration|particulars|description|details/i.test(h),
        )
        const targetIdx = remarkIdx >= 0 ? remarkIdx : Math.min(1, prev.length - 1)
        prev[targetIdx] = prev[targetIdx]
          ? `${prev[targetIdx]} ${joined}`
          : joined
      }
    }
  }

  if (!headers || dateRowCount === 0 || stitchedRecords.length === 0) {
    return {
      status: 'no-rows',
      csvText: '',
      rowCount: 0,
      nonWhitespaceChars,
      rawLines,
    }
  }

  const csvLines = [
    headers.map(escapeCsvField).join(','),
    ...stitchedRecords.map((rec) => rec.map(escapeCsvField).join(',')),
  ]

  return {
    status: 'ok',
    csvText: csvLines.join('\n'),
    rowCount: stitchedRecords.length,
    nonWhitespaceChars,
    rawLines,
  }
}

function isWorkerLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err)
  return /worker|failed to fetch|dynamically imported module|mime type|unexpected token '<'|networkerror|cannot find module/i.test(
    msg,
  )
}

/**
 * Lazy-loads `pdfjs-dist` (zero main-bundle bloat) with the static local worker served at
 * `/pdf.worker.min.mjs` (synced from `node_modules/pdfjs-dist/build/pdf.worker.min.mjs`).
 * Reads bytes once (or reuses `options.sourceBytes`) and passes `.slice()` to every
 * `getDocument` call so worker buffer transfers never detach bytes on password retries.
 */
export async function extractBankPdfToCsv(
  file: File,
  options: PdfExtractionOptions = {},
): Promise<PdfExtractionResult> {
  if (file.size > MAX_PDF_SIZE_BYTES) {
    return {
      status: 'invalid-pdf',
      message: `PDF exceeds the 25 MB safety limit (${(file.size / (1024 * 1024)).toFixed(1)} MB). Try downloading a shorter date range from your bank portal.`,
    }
  }

  let originalBytes: Uint8Array
  try {
    originalBytes = options.sourceBytes ?? new Uint8Array(await file.arrayBuffer())
  } catch (err) {
    return {
      status: 'error',
      message: `Could not read file bytes: ${err instanceof Error ? err.message : 'Unknown error'}`,
    }
  }

  if (!hasPdfMagicHeader(originalBytes)) {
    return {
      status: 'invalid-pdf',
      message:
        'This file does not start with a valid %PDF- header. It may be renamed, corrupted, or an HTML download from your bank portal.',
    }
  }

  let pdfjsLib: typeof import('pdfjs-dist')
  try {
    pdfjsLib = await import('pdfjs-dist')
  } catch (err) {
    return {
      status: 'worker-error',
      message: `PDF parser module failed to load: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_PUBLIC_URL

  let loadingTask: ReturnType<typeof pdfjsLib.getDocument> | null = null
  let pdf: Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']> | null = null

  try {
    // Pass `.slice()` so worker transfer NEVER detaches `originalBytes` on password retry!
    loadingTask = pdfjsLib.getDocument({
      data: originalBytes.slice(),
      password: options.password,
    })

    let passwordErrorKind: 'needs-password' | 'wrong-password' | null = null
    loadingTask.onPassword = (
      _updateCallback: (password: string) => void,
      reason: number,
    ) => {
      passwordErrorKind =
        reason === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD
          ? 'wrong-password'
          : 'needs-password'
      throw new Error(passwordErrorKind)
    }

    try {
      pdf = await loadingTask.promise
    } catch (err) {
      if (passwordErrorKind === 'wrong-password') {
        return {
          status: 'wrong-password',
          message: 'Incorrect PDF password. Please try again.',
        }
      }
      if (
        passwordErrorKind === 'needs-password' ||
        (err instanceof Error && /password/i.test(err.message))
      ) {
        return {
          status: 'needs-password',
          message: 'This bank statement PDF is password-protected.',
        }
      }
      if (isWorkerLoadError(err)) {
        return {
          status: 'worker-error',
          message: `PDF worker failed to load (${PDF_WORKER_PUBLIC_URL}): ${err instanceof Error ? err.message : String(err)}`,
        }
      }
      throw err
    }

    const totalPages = pdf.numPages
    const pages: PdfTextToken[][] = []

    for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
      options.onProgress?.({ page: pageNum, totalPages })
      const page = await pdf.getPage(pageNum)
      const content = await page.getTextContent()
      const tokens: PdfTextToken[] = []
      for (const item of content.items) {
        if ('str' in item && typeof item.str === 'string' && Array.isArray(item.transform)) {
          const itemHeight =
            'height' in item && typeof item.height === 'number' && item.height > 0
              ? item.height
              : Math.abs(Number(item.transform[3]) || 0)
          const itemWidth =
            'width' in item && typeof item.width === 'number' && item.width >= 0
              ? item.width
              : undefined
          tokens.push({
            str: item.str,
            x: Number(item.transform[4]) || 0,
            y: Number(item.transform[5]) || 0,
            width: itemWidth,
            height: itemHeight > 0 ? itemHeight : undefined,
          })
        }
      }
      pages.push(tokens)
    }

    const reconstructed = reconstructStatementCsvFromItems(pages)
    if (reconstructed.status === 'scanned') {
      return {
        status: 'scanned',
        pageCount: totalPages,
        nonWhitespaceChars: reconstructed.nonWhitespaceChars,
        message:
          'This PDF looks scanned or image-based without selectable text. Download a digital text-based PDF or CSV from your bank portal.',
      }
    }

    if (reconstructed.status === 'no-rows') {
      return {
        status: 'no-rows',
        pageCount: totalPages,
        nonWhitespaceChars: reconstructed.nonWhitespaceChars,
        rawLines: reconstructed.rawLines,
        message:
          'Text was extracted from this PDF, but no standard bank statement table rows were detected. Inspect the extracted lines below or send them to the manual mapper.',
      }
    }

    return {
      status: 'ok',
      csvText: reconstructed.csvText,
      rowCount: reconstructed.rowCount,
      pageCount: totalPages,
      rawLines: reconstructed.rawLines,
      nonWhitespaceChars: reconstructed.nonWhitespaceChars,
    }
  } catch (err) {
    if (isWorkerLoadError(err)) {
      return {
        status: 'worker-error',
        message: `PDF worker failed to load (${PDF_WORKER_PUBLIC_URL}): ${err instanceof Error ? err.message : String(err)}`,
      }
    }
    return {
      status: 'error',
      message:
        err instanceof Error
          ? err.message
          : 'Failed to read bank statement PDF.',
    }
  } finally {
    if (pdf) {
      try {
        await pdf.cleanup()
      } catch {
        // Ignore cleanup errors
      }
    }
    if (loadingTask) {
      try {
        await loadingTask.destroy()
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}
