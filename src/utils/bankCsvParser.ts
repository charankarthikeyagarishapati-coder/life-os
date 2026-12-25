import { getCurrentTime24, getTodayISO } from '../data/moneyConstants'
import {
  categorizeExpense,
  generateTransactionId,
  normalizeMerchantKey,
  titleCase,
} from '../services/moneyParser'
import type {
  ExpenseCategory,
  MerchantRules,
  RuleSuggestion,
  Transaction,
} from '../types/money'
import {
  buildDuplicateIndex,
  extractUtrRef,
  findDuplicateInIndex,
  fromPaise,
  registerInDuplicateIndex,
  toPaise,
  type DuplicateMatchRule,
} from './moneyCalculations'

export const HIGH_VALUE_THRESHOLD_INR = 50_000

export interface CsvColumnMapping {
  hasHeader: boolean
  dateCol: string | null
  timeCol: string | null
  descCol: string | null
  debitCol: string | null
  creditCol: string | null
  amountCol: string | null
  typeCol: string | null
  categoryCol: string | null
  notesCol: string | null
  ignoredBalanceCol: string | null
  ignoredRefCol: string | null
}

export interface CsvColumnIndices {
  dateIdx: number
  descIdx: number
  debitIdx: number
  creditIdx: number
  balanceIdx: number
  refIdx: number
  typeIdx: number
  amountIdx: number
  timeIdx: number
  categoryIdx: number
  notesIdx: number
}

export interface CsvColumnOverride {
  dateIdx?: number
  descIdx?: number
  debitIdx?: number
  creditIdx?: number
  balanceIdx?: number
  refIdx?: number
}

export interface CsvDuplicateInfo {
  matchRule: DuplicateMatchRule
  existingId: string
  existingDate: string
  existingMerchant: string
  existingAmount: number
  existingRefId: string
}

export interface DuplicateMatchDetail {
  incoming: Transaction
  matchedExisting: Transaction
  matchRule: DuplicateMatchRule
}

export interface CsvSampleRow {
  date: string
  refId: string
  remarks: string
  debit: number | null
  credit: number | null
  status: 'Valid Debit' | 'Credit (CR)' | 'Duplicate' | 'Summary / Invalid'
  duplicateInfo?: CsvDuplicateInfo
}

export interface CsvImportPreview {
  rawCsv: string
  defaultDate: string
  headers: string[]
  columnIndices: CsvColumnIndices
  mapping: CsvColumnMapping
  realignedNotice: string | null
  toImport: Transaction[]
  skippedCredits: number
  skippedDuplicates: number
  skippedSummaryRows: number
  duplicateMatches: DuplicateMatchDetail[]
  duplicateMonths: string[]
  sampleRows: CsvSampleRow[]
  importedMonths: string[]
  flaggedHighValue: Transaction[]
  totalImportSum: number
  suggestions: RuleSuggestion[]
}

/**
 * Full RFC-4180 CSV parser supporting quoted fields, embedded commas, escaped quotes (""),
 * and CRLF/LF newlines inside quotes.
 */
export function parseRfc4180Csv(raw: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  const text = raw.replace(/^\uFEFF/, '')

  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"'
        i++
      } else if (ch === '"') {
        inQuotes = false
      } else {
        field += ch
      }
      continue
    }

    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(field.trim())
      field = ''
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim())
      if (row.some((c) => c.length > 0)) rows.push(row)
      row = []
      field = ''
      i++
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim())
      if (row.some((c) => c.length > 0)) rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
  }

  row.push(field.trim())
  if (row.some((c) => c.length > 0)) rows.push(row)
  return rows
}

const SUMMARY_OR_METADATA_PATTERN =
  /^(?:opening\s*balance|closing\s*balance|total|grand\s*total|sub\s*total|brought\s*forward|carried\s*forward|statement\s*summary|b\/f|c\/f)\b/i

const NARRATION_HINT_PATTERN =
  /\b(?:upi|upiar|upiab|imps|neft|rtgs|mobft|pos|atm|ach|ecs|nach|\/dr\/|\/cr\/)\b/i

const REF_TOKEN_PATTERN = /^[A-Za-z0-9/_-]{4,32}$/

/** Parses Indian formatted amounts like "1,234.50", "₹ 1,234", "500.00 Cr", "200 Dr". */
function parseCurrencyAmount(raw: string): number | null {
  if (!raw) return null
  const cleaned = raw
    .replace(/[₹$,\s]/g, '')
    .replace(/(?:dr|cr|inr|rs\.?)$/i, '')
    .replace(/\b(?:dr|cr|inr|rs\.?)\b/gi, '')
    .trim()
  if (!cleaned || cleaned === '-' || cleaned === '.' || cleaned === '--') {
    return null
  }
  const val = Number(cleaned)
  if (!Number.isFinite(val) || val <= 0) return null
  return fromPaise(toPaise(val))
}

function looksNumericCell(raw: string): boolean {
  const trimmed = (raw ?? '').trim()
  if (!trimmed || trimmed === '-' || trimmed === '--') return false
  const cleaned = trimmed
    .replace(/[₹$,\s]/g, '')
    .replace(/(?:dr|cr|inr|rs\.?)$/i, '')
    .trim()
  return /^-?\d+(?:\.\d{1,2})?$/.test(cleaned)
}

function parseDateFlexible(input: string, fallback: string): string {
  const trimmed = (input ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed

  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed)
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`
  }

  const dmy2 = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/.exec(trimmed)
  if (dmy2) {
    return `20${dmy2[3]}-${dmy2[2].padStart(2, '0')}-${dmy2[1].padStart(2, '0')}`
  }

  const monMap: Record<string, string> = {
    jan: '01',
    feb: '02',
    mar: '03',
    apr: '04',
    may: '05',
    jun: '06',
    jul: '07',
    aug: '08',
    sep: '09',
    oct: '10',
    nov: '11',
    dec: '12',
  }
  const dMonY = /^(\d{1,2})[\s/-]([A-Za-z]{3})[A-Za-z]*[\s/-](\d{2,4})$/.exec(trimmed)
  if (dMonY) {
    const mm = monMap[dMonY[2].toLowerCase()]
    const yy = dMonY[3].length === 2 ? `20${dMonY[3]}` : dMonY[3]
    if (mm) return `${yy}-${mm}-${dMonY[1].padStart(2, '0')}`
  }

  return fallback
}

function normalizeTime24(raw: string): string {
  const m = /\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i.exec(raw ?? '')
  if (!m) return getCurrentTime24()
  let h = Number(m[1])
  const min = m[2]
  const mer = (m[3] ?? '').toLowerCase()
  if (mer === 'pm' && h < 12) h += 12
  if (mer === 'am' && h === 12) h = 0
  if (h < 0 || h > 23) return getCurrentTime24()
  return `${String(h).padStart(2, '0')}:${min}`
}

function matchColumnIndex(
  headers: string[],
  predicates: Array<(h: string) => boolean>,
  excluded = new Set<number>(),
): number {
  for (const pred of predicates) {
    const idx = headers.findIndex((h, i) => !excluded.has(i) && pred(h))
    if (idx >= 0) return idx
  }
  return -1
}

function isKnownCategory(raw: string): ExpenseCategory | null {
  const lower = raw.toLowerCase().trim()
  if (!lower) return null
  if (lower.includes('food') || lower.includes('snack')) return 'Food & Snacks'
  if (lower.includes('station') || lower.includes('book')) return 'Stationery & Books'
  if (lower.includes('fuel') || lower.includes('travel') || lower.includes('transport')) {
    return 'Fuel & Travel'
  }
  if (lower.includes('sport') || lower.includes('leisure') || lower.includes('entertain')) {
    return 'Sports & Leisure'
  }
  if (lower.includes('misc')) return 'Miscellaneous'
  return null
}

/** Finds the most common (modal) column count across the first 20 non-empty data rows. */
function getModalColumnCount(dataRows: string[][]): number {
  const counts = new Map<number, number>()
  const sample = dataRows.slice(0, 20)
  for (const r of sample) {
    counts.set(r.length, (counts.get(r.length) ?? 0) + 1)
  }
  let bestLen = 0
  let bestFreq = 0
  for (const [len, freq] of counts.entries()) {
    if (freq > bestFreq) {
      bestLen = len
      bestFreq = freq
    }
  }
  return bestLen
}

/** Fraction of non-empty sample values in column `idx` that look numeric. */
function columnNumericRatio(dataRows: string[][], idx: number): number {
  if (idx < 0) return 0
  let nonEmpty = 0
  let numeric = 0
  for (const r of dataRows.slice(0, 20)) {
    const cell = (r[idx] ?? '').trim()
    if (!cell || cell === '-' || cell === '--') continue
    nonEmpty += 1
    if (looksNumericCell(cell)) numeric += 1
  }
  return nonEmpty === 0 ? 0 : numeric / nonEmpty
}

/** Fraction of sample rows where column `idx` is non-empty and predominantly non-numeric. */
function columnNonNumericTextRatio(dataRows: string[][], idx: number): number {
  if (idx < 0) return 0
  let nonEmpty = 0
  let nonNumeric = 0
  for (const r of dataRows.slice(0, 20)) {
    const cell = (r[idx] ?? '').trim()
    if (!cell || cell === '-' || cell === '--') continue
    nonEmpty += 1
    if (!looksNumericCell(cell)) nonNumeric += 1
  }
  return nonEmpty === 0 ? 0 : nonNumeric / nonEmpty
}

export function previewBankCsv(
  raw: string,
  merchantRules: MerchantRules,
  existingTransactions: Transaction[],
  defaultDate: string = getTodayISO(),
  manualOverride?: CsvColumnOverride,
): CsvImportPreview {
  const rows = parseRfc4180Csv(raw)
  const emptyIndices: CsvColumnIndices = {
    dateIdx: -1,
    descIdx: -1,
    debitIdx: -1,
    creditIdx: -1,
    balanceIdx: -1,
    refIdx: -1,
    typeIdx: -1,
    amountIdx: -1,
    timeIdx: -1,
    categoryIdx: -1,
    notesIdx: -1,
  }
  const emptyMapping: CsvColumnMapping = {
    hasHeader: false,
    dateCol: null,
    timeCol: null,
    descCol: null,
    debitCol: null,
    creditCol: null,
    amountCol: null,
    typeCol: null,
    categoryCol: null,
    notesCol: null,
    ignoredBalanceCol: null,
    ignoredRefCol: null,
  }

  if (rows.length === 0) {
    return {
      rawCsv: raw,
      defaultDate,
      headers: [],
      columnIndices: emptyIndices,
      mapping: emptyMapping,
      realignedNotice: null,
      toImport: [],
      skippedCredits: 0,
      skippedDuplicates: 0,
      skippedSummaryRows: 0,
      duplicateMatches: [],
      duplicateMonths: [],
      sampleRows: [],
      importedMonths: [],
      flaggedHighValue: [],
      totalImportSum: 0,
      suggestions: [],
    }
  }

  const duplicateIndex = buildDuplicateIndex(existingTransactions)
  const duplicateMatches: DuplicateMatchDetail[] = []

  const headerRawLower = rows[0].map((c) => c.toLowerCase().trim())
  const headerKeywords = [
    'date',
    'narration',
    'description',
    'particulars',
    'remarks',
    'withdrawal',
    'deposit',
    'debit',
    'credit',
    'balance',
    'amount',
    'chq',
    'utr',
    'tran',
  ]
  const hasHeader =
    headerRawLower.length >= 2 &&
    headerRawLower.filter((h) => headerKeywords.some((kw) => h.includes(kw)))
      .length >= 2

  const toImport: Transaction[] = []
  const sampleRows: CsvSampleRow[] = []
  const suggestionsMap = new Map<string, RuleSuggestion>()
  let skippedCredits = 0
  let skippedDuplicates = 0
  let skippedSummaryRows = 0
  let realignedNotice: string | null = null

  if (hasHeader) {
    let headers = [...rows[0]]
    const dataRows = rows.slice(1)
    const modalCols = getModalColumnCount(dataRows)

    // -----------------------------------------------------------------------
    // 1. Auto-detect Union Bank-style 5-col header + 6-col data shift!
    // -----------------------------------------------------------------------
    if (modalCols === headers.length + 1 && dataRows.length > 0) {
      const sample = dataRows.slice(0, 20)
      let refHits = 0
      let narrationHits = 0
      for (const r of sample) {
        const col1 = (r[1] ?? '').trim()
        const col2 = (r[2] ?? '').trim()
        if (col1 && !/\s/.test(col1) && REF_TOKEN_PATTERN.test(col1)) {
          refHits += 1
        }
        if (col2 && (NARRATION_HINT_PATTERN.test(col2) || /[A-Za-z]{3,}/.test(col2))) {
          narrationHits += 1
        }
      }
      const threshold = Math.max(1, Math.floor(sample.length * 0.5))
      if (refHits >= threshold && narrationHits >= threshold) {
        headers = [headers[0], 'Ref / Tran ID', ...headers.slice(1)]
        realignedNotice =
          `Auto-aligned ${modalCols}-column data rows with ${rows[0].length}-column header by inserting inferred "Ref / Tran ID" at column 2.`
      }
    }

    const headerLower = headers.map((c) => c.toLowerCase().trim())
    const used = new Set<number>()

    let balanceIdx = matchColumnIndex(headerLower, [
      (h) => h.includes('closing balance'),
      (h) => h.includes('balance'),
    ])
    if (balanceIdx >= 0) used.add(balanceIdx)

    let refIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h.includes('transaction id') || h.includes('tran id') || h.includes('trans id'),
        (h) => h.includes('chq/ref') || h.includes('chq') || h.includes('cheque'),
        (h) => h.includes('utr') || h.includes('rrn'),
        (h) => h.includes('ref no') || h.includes('ref id') || h.includes('ref'),
      ],
      used,
    )
    if (refIdx >= 0) used.add(refIdx)

    let dateIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h === 'date' || h.includes('txn date') || h.includes('transaction date'),
        (h) => h.includes('value date') || h.includes('date'),
      ],
      used,
    )
    if (dateIdx >= 0) used.add(dateIdx)

    const timeIdx = matchColumnIndex(
      headerLower,
      [(h) => h === 'time' || h.includes('time')],
      used,
    )
    if (timeIdx >= 0) used.add(timeIdx)

    let descIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h.includes('transaction remarks') || h.includes('remarks'),
        (h) => h.includes('narration') || h.includes('particulars'),
        (h) => h.includes('description') || h.includes('merchant') || h.includes('shop'),
        (h) => h.includes('detail') || h.includes('item') || h.includes('title'),
      ],
      used,
    )
    if (descIdx >= 0) used.add(descIdx)

    let debitIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h.includes('withdrawal'),
        (h) => h.includes('debit'),
        (h) => /^dr(\s|$|\()/i.test(h),
        (h) => h.includes('outflow') || h.includes('paid'),
      ],
      used,
    )
    if (debitIdx >= 0) used.add(debitIdx)

    let creditIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h.includes('deposit'),
        (h) => h.includes('credit'),
        (h) => /^cr(\s|$|\()/i.test(h),
        (h) => h.includes('inflow'),
      ],
      used,
    )
    if (creditIdx >= 0) used.add(creditIdx)

    const typeIdx = matchColumnIndex(
      headerLower,
      [
        (h) => h.includes('dr/cr') || h.includes('cr/dr'),
        (h) => h === 'type' || h.includes('txn type') || h.includes('transaction type'),
      ],
      used,
    )
    if (typeIdx >= 0) used.add(typeIdx)

    const amountIdx = matchColumnIndex(
      headerLower,
      [(h) => h === 'amount' || h.includes('amount') || h.includes('value')],
      used,
    )
    if (amountIdx >= 0) used.add(amountIdx)

    const categoryIdx = matchColumnIndex(
      headerLower,
      [(h) => h.includes('category')],
      used,
    )
    if (categoryIdx >= 0) used.add(categoryIdx)

    const notesIdx = matchColumnIndex(
      headerLower,
      [(h) => h.includes('note') || h.includes('comment')],
      used,
    )

    // -----------------------------------------------------------------------
    // 2. Content-type validation guard: realign trailing 3 numeric columns
    //    if mapped Debit/Credit hold mostly non-numeric narration text!
    // -----------------------------------------------------------------------
    if (!manualOverride && modalCols >= 5 && dataRows.length > 0) {
      const debitLooksText =
        debitIdx >= 0 && columnNonNumericTextRatio(dataRows, debitIdx) > 0.5
      const creditLooksText =
        creditIdx >= 0 && columnNonNumericTextRatio(dataRows, creditIdx) > 0.5
      const trailingBalanceNum = columnNumericRatio(dataRows, modalCols - 1)
      const trailingCreditNum = columnNumericRatio(dataRows, modalCols - 2)
      const trailingDebitNum = columnNumericRatio(dataRows, modalCols - 3)

      const trailingAreNumeric =
        trailingBalanceNum >= 0.6 &&
        (trailingDebitNum >= 0.5 || trailingCreditNum >= 0.5)

      if ((debitLooksText || creditLooksText) && trailingAreNumeric) {
        balanceIdx = modalCols - 1
        creditIdx = modalCols - 2
        debitIdx = modalCols - 3
        if (descIdx >= debitIdx || descIdx < 0) {
          descIdx = Math.max(0, debitIdx - 1)
        }
        realignedNotice =
          realignedNotice ??
          'Detected narration text inside amount column — realigned Debit, Credit, and Balance from the rightmost 3 numeric columns.'
      }
    }

    // Apply user's explicit UI column mapping overrides if provided
    if (manualOverride) {
      if (manualOverride.dateIdx !== undefined) dateIdx = manualOverride.dateIdx
      if (manualOverride.descIdx !== undefined) descIdx = manualOverride.descIdx
      if (manualOverride.debitIdx !== undefined) debitIdx = manualOverride.debitIdx
      if (manualOverride.creditIdx !== undefined) creditIdx = manualOverride.creditIdx
      if (manualOverride.balanceIdx !== undefined) balanceIdx = manualOverride.balanceIdx
      if (manualOverride.refIdx !== undefined) refIdx = manualOverride.refIdx
    }

    // Ensure headers array covers modalCols for dropdown display
    while (headers.length < modalCols) {
      headers.push(`Column ${headers.length + 1}`)
    }

    const colLabel = (idx: number) => (idx >= 0 ? headers[idx] ?? `Col ${idx + 1}` : null)

    const columnIndices: CsvColumnIndices = {
      dateIdx,
      descIdx,
      debitIdx,
      creditIdx,
      balanceIdx,
      refIdx,
      typeIdx,
      amountIdx,
      timeIdx,
      categoryIdx,
      notesIdx,
    }

    const mapping: CsvColumnMapping = {
      hasHeader: true,
      dateCol: colLabel(dateIdx),
      timeCol: colLabel(timeIdx),
      descCol: colLabel(descIdx),
      debitCol: colLabel(debitIdx),
      creditCol: colLabel(creditIdx),
      amountCol: colLabel(amountIdx),
      typeCol: colLabel(typeIdx),
      categoryCol: colLabel(categoryIdx),
      notesCol: colLabel(notesIdx),
      ignoredBalanceCol: colLabel(balanceIdx),
      ignoredRefCol: colLabel(refIdx),
    }

    for (let i = 0; i < dataRows.length; i++) {
      const cols = dataRows[i]
      const rawDate = (dateIdx >= 0 ? cols[dateIdx] ?? '' : '').trim()
      const rawDesc = (descIdx >= 0 ? cols[descIdx] ?? '' : '').trim()
      const rawRefCol = (refIdx >= 0 ? cols[refIdx] ?? '' : '').trim()
      const rowJoined = cols.join(' ').trim()

      const parsedDate = parseDateFlexible(rawDate, defaultDate)
      const refId =
        extractUtrRef(rawRefCol) ??
        extractUtrRef(rawDesc) ??
        (rawRefCol && !/\s/.test(rawRefCol) ? rawRefCol : undefined)

      if (
        !rowJoined ||
        SUMMARY_OR_METADATA_PATTERN.test(rawDesc) ||
        SUMMARY_OR_METADATA_PATTERN.test(rawDate)
      ) {
        skippedSummaryRows += 1
        if (sampleRows.length < 3) {
          sampleRows.push({
            date: rawDate || parsedDate,
            refId: refId ?? '',
            remarks: rawDesc || rowJoined.slice(0, 48),
            debit: null,
            credit: null,
            status: 'Summary / Invalid',
          })
        }
        continue
      }

      const rawType = (typeIdx >= 0 ? cols[typeIdx] ?? '' : '').toLowerCase().trim()
      const rawDebitStr = debitIdx >= 0 ? cols[debitIdx] ?? '' : ''
      const rawCreditStr = creditIdx >= 0 ? cols[creditIdx] ?? '' : ''

      let debitAmount: number | null = null
      let creditAmount: number | null = null
      let isCreditRow = false

      if (debitIdx >= 0) {
        debitAmount = parseCurrencyAmount(rawDebitStr)
        creditAmount = creditIdx >= 0 ? parseCurrencyAmount(rawCreditStr) : null
        // Union Bank rows sometimes carry trailing "Dr"/"Cr" on single values
        if (debitAmount && /\bcr\b/i.test(rawDebitStr) && !/\bdr\b/i.test(rawDebitStr)) {
          creditAmount = debitAmount
          debitAmount = null
        }
        if (!debitAmount && creditAmount) {
          isCreditRow = true
        }
      } else if (amountIdx >= 0) {
        const rawAmtStr = cols[amountIdx] ?? ''
        const isCrIndicator =
          /\b(?:cr|credit|deposit)\b/i.test(rawType) || /\bcr\b/i.test(rawAmtStr)
        if (isCrIndicator) {
          creditAmount = parseCurrencyAmount(rawAmtStr)
          isCreditRow = true
        } else {
          debitAmount = parseCurrencyAmount(rawAmtStr)
        }
      } else {
        skippedSummaryRows += 1
        continue
      }

      if (isCreditRow) {
        skippedCredits += 1
        if (sampleRows.length < 3) {
          sampleRows.push({
            date: parsedDate,
            refId: refId ?? '',
            remarks: rawDesc,
            debit: null,
            credit: creditAmount,
            status: 'Credit (CR)',
          })
        }
        continue
      }

      if (!debitAmount || !rawDesc) {
        skippedSummaryRows += 1
        if (sampleRows.length < 3) {
          sampleRows.push({
            date: parsedDate,
            refId: refId ?? '',
            remarks: rawDesc || rowJoined.slice(0, 48),
            debit: debitAmount,
            credit: creditAmount,
            status: 'Summary / Invalid',
          })
        }
        continue
      }

      const time = normalizeTime24(timeIdx >= 0 ? cols[timeIdx] ?? '' : '')
      const description = titleCase(rawDesc)
      const rawCat = categoryIdx >= 0 ? cols[categoryIdx] ?? '' : ''
      const explicitCat = isKnownCategory(rawCat)
      const notes = notesIdx >= 0 ? (cols[notesIdx] ?? '').trim() : ''

      const type: Transaction['type'] = rawType.includes('borrow')
        ? 'borrowed'
        : rawType.includes('lent') || rawType.includes('lend')
          ? 'lent'
          : 'expense'

      const { category: autoCat } = categorizeExpense(description, merchantRules)
      const finalCategory = type === 'expense' ? explicitCat ?? autoCat : 'Udhaar'

      const tx: Transaction = {
        id: generateTransactionId('csv'),
        date: parsedDate,
        time,
        description,
        merchantKey: normalizeMerchantKey(description),
        amount: debitAmount,
        type,
        category: finalCategory,
        person: type === 'expense' ? undefined : description,
        notes,
        refId,
        settled: type === 'expense' ? undefined : false,
        source: 'csv',
        createdAt: new Date().toISOString(),
      }

      const dupMatch = findDuplicateInIndex(duplicateIndex, tx)
      if (dupMatch) {
        skippedDuplicates += 1
        duplicateMatches.push({
          incoming: tx,
          matchedExisting: dupMatch.matchedExisting,
          matchRule: dupMatch.matchRule,
        })
        if (sampleRows.length < 3) {
          sampleRows.push({
            date: parsedDate,
            refId: refId ?? '',
            remarks: rawDesc,
            debit: debitAmount,
            credit: null,
            status: 'Duplicate',
            duplicateInfo: {
              matchRule: dupMatch.matchRule,
              existingId: dupMatch.matchedExisting.id,
              existingDate: dupMatch.matchedExisting.date,
              existingMerchant: dupMatch.matchedExisting.description,
              existingAmount: dupMatch.matchedExisting.amount,
              existingRefId: dupMatch.matchedExisting.refId ?? '',
            },
          })
        }
        continue
      }

      registerInDuplicateIndex(duplicateIndex, tx)
      toImport.push(tx)
      if (sampleRows.length < 3) {
        sampleRows.push({
          date: parsedDate,
          refId: refId ?? '',
          remarks: rawDesc,
          debit: debitAmount,
          credit: null,
          status: 'Valid Debit',
        })
      }

      if (
        tx.type === 'expense' &&
        !merchantRules[tx.merchantKey] &&
        !suggestionsMap.has(tx.merchantKey)
      ) {
        suggestionsMap.set(tx.merchantKey, {
          merchantKey: tx.merchantKey,
          displayName: tx.description,
          category: finalCategory,
        })
      }
    }

    const totalPaise = toImport
      .filter((t) => t.type === 'expense')
      .reduce((sum, t) => sum + toPaise(t.amount), 0)

    const importedMonths = Array.from(
      new Set(toImport.map((t) => t.date.slice(0, 7))),
    ).sort()
    const duplicateMonths = Array.from(
      new Set(duplicateMatches.map((d) => d.matchedExisting.date.slice(0, 7))),
    ).sort()

    return {
      rawCsv: raw,
      defaultDate,
      headers,
      columnIndices,
      mapping,
      realignedNotice,
      toImport,
      skippedCredits,
      skippedDuplicates,
      skippedSummaryRows,
      duplicateMatches,
      duplicateMonths,
      sampleRows,
      importedMonths,
      flaggedHighValue: toImport.filter(
        (t) => t.type === 'expense' && t.amount > HIGH_VALUE_THRESHOLD_INR,
      ),
      totalImportSum: fromPaise(totalPaise),
      suggestions: Array.from(suggestionsMap.values()),
    }
  }

  // Headerless fallback
  for (const cols of rows) {
    if (cols.length < 3) {
      skippedSummaryRows += 1
      continue
    }
    const lineJoined = cols.join(' ')
    if (SUMMARY_OR_METADATA_PATTERN.test(lineJoined)) {
      skippedSummaryRows += 1
      continue
    }
    if (/\b(?:cr|credit|deposit)\b/i.test(lineJoined)) {
      skippedCredits += 1
      continue
    }

    const datePart =
      cols.find((c) => /\d{2,4}[/-]\d{1,2}[/-]\d{2,4}/.test(c)) ?? ''
    const timePart =
      cols.find((c) => /^\d{1,2}:\d{2}(\s*[ap]m)?$/i.test(c)) ?? ''
    const descPart =
      cols.find(
        (c) => c !== datePart && c !== timePart && /[a-zA-Z]{2,}/.test(c),
      ) ?? ''
    const amtPart =
      [...cols]
        .reverse()
        .find(
          (c) =>
            c !== datePart &&
            c !== timePart &&
            c !== descPart &&
            /^(?:₹|rs\.?|inr|-|\+)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:dr)?$/i.test(c),
        ) ?? ''
    const amount = parseCurrencyAmount(amtPart)
    if (!amount || !descPart) {
      skippedSummaryRows += 1
      continue
    }

    const parsedDate = parseDateFlexible(datePart, defaultDate)
    const description = titleCase(descPart)
    const { category } = categorizeExpense(description, merchantRules)
    const refId = extractUtrRef(lineJoined) ?? undefined
    const tx: Transaction = {
      id: generateTransactionId('csv'),
      date: parsedDate,
      time: normalizeTime24(timePart),
      description,
      merchantKey: normalizeMerchantKey(description),
      amount,
      type: 'expense',
      category,
      notes: '',
      refId,
      source: 'csv',
      createdAt: new Date().toISOString(),
    }

    const dupMatch = findDuplicateInIndex(duplicateIndex, tx)
    if (dupMatch) {
      skippedDuplicates += 1
      duplicateMatches.push({
        incoming: tx,
        matchedExisting: dupMatch.matchedExisting,
        matchRule: dupMatch.matchRule,
      })
      if (sampleRows.length < 3) {
        sampleRows.push({
          date: parsedDate,
          refId: refId ?? '',
          remarks: descPart,
          debit: amount,
          credit: null,
          status: 'Duplicate',
          duplicateInfo: {
            matchRule: dupMatch.matchRule,
            existingId: dupMatch.matchedExisting.id,
            existingDate: dupMatch.matchedExisting.date,
            existingMerchant: dupMatch.matchedExisting.description,
            existingAmount: dupMatch.matchedExisting.amount,
            existingRefId: dupMatch.matchedExisting.refId ?? '',
          },
        })
      }
      continue
    }
    registerInDuplicateIndex(duplicateIndex, tx)
    toImport.push(tx)
    if (sampleRows.length < 3) {
      sampleRows.push({
        date: parsedDate,
        refId: refId ?? '',
        remarks: descPart,
        debit: amount,
        credit: null,
        status: 'Valid Debit',
      })
    }
  }

  const totalPaise = toImport.reduce((sum, t) => sum + toPaise(t.amount), 0)
  const importedMonths = Array.from(
    new Set(toImport.map((t) => t.date.slice(0, 7))),
  ).sort()
  const duplicateMonths = Array.from(
    new Set(duplicateMatches.map((d) => d.matchedExisting.date.slice(0, 7))),
  ).sort()

  return {
    rawCsv: raw,
    defaultDate,
    headers: [],
    columnIndices: emptyIndices,
    mapping: emptyMapping,
    realignedNotice: null,
    toImport,
    skippedCredits,
    skippedDuplicates,
    skippedSummaryRows,
    duplicateMatches,
    duplicateMonths,
    sampleRows,
    importedMonths,
    flaggedHighValue: toImport.filter((t) => t.amount > HIGH_VALUE_THRESHOLD_INR),
    totalImportSum: fromPaise(totalPaise),
    suggestions: Array.from(suggestionsMap.values()),
  }
}
