import { getCurrentTime24, getTodayISO } from '../data/moneyConstants'
import type {
  ExpenseCategory,
  MerchantRules,
  RuleSuggestion,
  Transaction,
  TransactionType,
} from '../types/money'

export interface ParseResult {
  transactions: Transaction[]
  unparsedLines: string[]
  suggestions: RuleSuggestion[]
}

export function normalizeMerchantKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[₹$,]/g, ' ')
    .replace(/[^a-z0-9\s&'-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function titleCase(text: string): string {
  const cleaned = text.trim().replace(/\s+/g, ' ')
  if (!cleaned) return ''
  return cleaned
    .split(' ')
    .map((word) => {
      if (word.length <= 2 && /^[A-Z]+$/.test(word)) return word
      return word.charAt(0).toUpperCase() + word.slice(1)
    })
    .join(' ')
}

export function generateTransactionId(prefix = 'tx'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const KEYWORD_RULES: Array<{ category: ExpenseCategory; keywords: string[] }> = [
  {
    category: 'Fuel & Travel',
    keywords: [
      'fuel',
      'petrol',
      'diesel',
      'cng',
      'gas',
      'station',
      'bunk',
      'iocl',
      'bpcl',
      'hpcl',
      'auto',
      'cab',
      'uber',
      'ola',
      'rapido',
      'metro',
      'bus',
      'train',
      'ticket',
      'travel',
      'ride',
      'parking',
      'toll',
      'puncture',
      'bike',
      'car wash',
    ],
  },
  {
    category: 'Stationery & Books',
    keywords: [
      'pen',
      'pens',
      'pencil',
      'book',
      'books',
      'notebook',
      'notebooks',
      'stationery',
      'xerox',
      'print',
      'printout',
      'photocopy',
      'paper',
      'marker',
      'highlighter',
      'record',
      'binder',
      'file',
      'calculator',
      'textbook',
      'notes',
      'exam pad',
    ],
  },
  {
    category: 'Food & Snacks',
    keywords: [
      'tiffin',
      'idli',
      'dosa',
      'vada',
      'puri',
      'upma',
      'breakfast',
      'lunch',
      'dinner',
      'meal',
      'food',
      'snack',
      'snacks',
      'manchuria',
      'manchurian',
      'noodles',
      'fried rice',
      'biryani',
      'rice',
      'curry',
      'roti',
      'chai',
      'tea',
      'coffee',
      'milk',
      'juice',
      'lassi',
      'shake',
      'ice cream',
      'icecream',
      'cake',
      'bakery',
      'samosa',
      'puff',
      'maggi',
      'pizza',
      'burger',
      'sandwich',
      'canteen',
      'restaurant',
      'cafe',
      'hotel',
      'swiggy',
      'zomato',
      'water',
      'fruit',
      'chocolate',
      'biscuit',
      'bun',
    ],
  },
  {
    category: 'Sports & Leisure',
    keywords: [
      'sport',
      'sports',
      'gym',
      'fitness',
      'badminton',
      'shuttle',
      'cricket',
      'football',
      'turf',
      'court',
      'game',
      'gaming',
      'movie',
      'cinema',
      'pvr',
      'inox',
      'netflix',
      'spotify',
      'prime',
      'bowling',
      'swim',
      'swimming',
      'leisure',
      'outing',
      'concert',
      'park',
      'racket',
      'ball',
      'jersey',
    ],
  },
]

export function findMatchingMerchantRule(
  text: string,
  merchantRules: MerchantRules,
): { ruleKey: string; category: ExpenseCategory } | null {
  const normalized = normalizeMerchantKey(text)
  if (!normalized) return null

  if (merchantRules[normalized]) {
    return { ruleKey: normalized, category: merchantRules[normalized] }
  }

  // Sort keys longest-first so "hari fuel station" matches before "hari"
  const sortedKeys = Object.keys(merchantRules).sort((a, b) => b.length - a.length)
  for (const key of sortedKeys) {
    if (!key) continue
    if (normalized.includes(key)) {
      return { ruleKey: key, category: merchantRules[key] }
    }
  }
  return null
}

export function categorizeExpense(
  description: string,
  merchantRules: MerchantRules,
): { category: ExpenseCategory; matchedRule: boolean; ruleKey?: string } {
  const ruleMatch = findMatchingMerchantRule(description, merchantRules)
  if (ruleMatch) {
    return {
      category: ruleMatch.category,
      matchedRule: true,
      ruleKey: ruleMatch.ruleKey,
    }
  }

  const lower = description.toLowerCase()
  for (const group of KEYWORD_RULES) {
    for (const kw of group.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const regex = new RegExp(`\\b${escaped}\\b`, 'i')
      if (regex.test(lower)) {
        return { category: group.category, matchedRule: false }
      }
    }
  }

  return { category: 'Miscellaneous', matchedRule: false }
}

/** Parse "8:30 AM", "10:30pm", "14:45" into 24-hour "HH:mm" */
function extractTime(segment: string): { time: string | null; rest: string } {
  const timeMatch =
    /\b(\d{1,2}):(\d{2})\s*(am|pm)?\b/i.exec(segment) ??
    /\b(\d{1,2})\s*(am|pm)\b/i.exec(segment)

  if (!timeMatch) {
    return { time: null, rest: segment }
  }

  let hour = Number(timeMatch[1])
  const minute = timeMatch[2] && !/^(am|pm)$/i.test(timeMatch[2]) ? Number(timeMatch[2]) : 0
  const meridiem = (timeMatch[3] ?? (/^(am|pm)$/i.test(timeMatch[2] ?? '') ? timeMatch[2] : '')).toLowerCase()

  if (meridiem === 'pm' && hour < 12) hour += 12
  if (meridiem === 'am' && hour === 12) hour = 0

  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) {
    return { time: null, rest: segment }
  }

  const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
  const rest = `${segment.slice(0, timeMatch.index)} ${segment.slice(timeMatch.index + timeMatch[0].length)}`
    .replace(/\s+/g, ' ')
    .trim()

  return { time: formatted, rest }
}

function parseDateFlexible(input: string, fallback: string): string {
  const trimmed = input.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(trimmed)
  if (dmy) {
    const day = dmy[1].padStart(2, '0')
    const month = dmy[2].padStart(2, '0')
    const year = dmy[3]
    return `${year}-${month}-${day}`
  }

  // DD/MM/YY
  const dmy2 = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2})$/.exec(trimmed)
  if (dmy2) {
    const day = dmy2[1].padStart(2, '0')
    const month = dmy2[2].padStart(2, '0')
    const year = `20${dmy2[3]}`
    return `${year}-${month}-${day}`
  }

  return fallback
}

function extractInlineDate(segment: string): { date: string | null; rest: string } {
  const iso = /\b(\d{4}-\d{2}-\d{2})\b/.exec(segment)
  if (iso) {
    const rest = `${segment.slice(0, iso.index)} ${segment.slice(iso.index + iso[0].length)}`
      .replace(/\s+/g, ' ')
      .trim()
    return { date: iso[1], rest }
  }
  const dmy = /\b(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b/.exec(segment)
  if (dmy) {
    const rest = `${segment.slice(0, dmy.index)} ${segment.slice(dmy.index + dmy[0].length)}`
      .replace(/\s+/g, ' ')
      .trim()
    return { date: parseDateFlexible(dmy[1], getTodayISO()), rest }
  }
  return { date: null, rest: segment }
}

/**
 * Splits daily note text by commas (outside numeric commas like 1,200), semicolons, or newlines.
 */
function splitDailyNoteSegments(raw: string): string[] {
  // Replace thousands-separator commas inside digits temporarily
  const protectedText = raw.replace(/(\d),(?=\d{3}\b)/g, '$1__THOUSAND__')
  return protectedText
    .split(/[\n;,]+/)
    .map((part) => part.replace(/__THOUSAND__/g, ',').trim())
    .filter(Boolean)
}

function parseAmountValue(raw: string): number | null {
  const cleaned = raw.replace(/[₹$,\s]/g, '')
  const val = Number(cleaned)
  if (!Number.isFinite(val) || val <= 0) return null
  return Math.round(val * 100) / 100
}

function buildRuleSuggestionIfNeeded(
  tx: Transaction,
  merchantRules: MerchantRules,
): RuleSuggestion | null {
  if (tx.type !== 'expense' || tx.category === 'Udhaar') return null
  const key = normalizeMerchantKey(tx.description)
  if (!key) return null
  if (merchantRules[key]) return null
  return {
    merchantKey: key,
    displayName: tx.description,
    category: tx.category,
  }
}

export function parseDailyNote(
  raw: string,
  baseDate: string,
  merchantRules: MerchantRules,
): ParseResult {
  const segments = splitDailyNoteSegments(raw)
  const transactions: Transaction[] = []
  const unparsedLines: string[] = []
  const suggestionMap = new Map<string, RuleSuggestion>()
  let lastTime = getCurrentTime24()

  for (const segment of segments) {
    const { date: inlineDate, rest: withoutDate } = extractInlineDate(segment)
    const { time: inlineTime, rest: clean } = extractTime(withoutDate)
    const txDate = inlineDate ?? baseDate
    const txTime = inlineTime ?? lastTime
    if (inlineTime) lastTime = inlineTime

    // 1. Check Borrowed patterns: "borrowed 500 from Nani", "took 500 from Ravi"
    const borrowedMatch =
      /\b(?:borrowed|took|loan\s+from|got\s+udhaar)\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s+(?:from|by)\s+(.+)/i.exec(
        clean,
      ) ??
      /\b(?:from)\s+([a-zA-Z][a-zA-Z\s'.]{1,25}?)\s+(?:borrowed|took)\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(
        clean,
      )

    if (borrowedMatch) {
      const isReversed = /^from\b/i.test(borrowedMatch[0])
      const amount = parseAmountValue(isReversed ? borrowedMatch[2] : borrowedMatch[1])
      const personRaw = (isReversed ? borrowedMatch[1] : borrowedMatch[2])
        .replace(/\b(?:for|today|yesterday)\b.*$/i, '')
        .trim()
      const person = titleCase(personRaw || 'Friend')
      if (amount) {
        transactions.push({
          id: generateTransactionId('note'),
          date: txDate,
          time: txTime,
          description: `Borrowed from ${person}`,
          merchantKey: normalizeMerchantKey(person),
          amount,
          type: 'borrowed',
          category: 'Udhaar',
          person,
          notes: '',
          settled: false,
          source: 'note',
          createdAt: new Date().toISOString(),
        })
        continue
      }
    }

    // 2. Check Lent patterns: "lent 200 to Hari", "gave 200 to Ravi"
    const lentMatch =
      /\b(?:lent|lend|gave|loaned)\s+(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)\s+(?:to|for)\s+(.+)/i.exec(
        clean,
      )
    if (lentMatch) {
      const amount = parseAmountValue(lentMatch[1])
      const personRaw = lentMatch[2]
        .replace(/\b(?:for|today|yesterday)\b.*$/i, '')
        .trim()
      const person = titleCase(personRaw || 'Friend')
      if (amount) {
        transactions.push({
          id: generateTransactionId('note'),
          date: txDate,
          time: txTime,
          description: `Lent to ${person}`,
          merchantKey: normalizeMerchantKey(person),
          amount,
          type: 'lent',
          category: 'Udhaar',
          person,
          notes: '',
          settled: false,
          source: 'note',
          createdAt: new Date().toISOString(),
        })
        continue
      }
    }

    // 3. Regular Expense: "spent 100 on tiffin", "100 at Hari Fuel Station", "100 veg manchuria", "tiffin 100"
    const amountMatch = /(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(clean)
    if (!amountMatch) {
      unparsedLines.push(segment)
      continue
    }

    const amount = parseAmountValue(amountMatch[1])
    if (!amount) {
      unparsedLines.push(segment)
      continue
    }

    const rawDesc = `${clean.slice(0, amountMatch.index)} ${clean.slice(
      amountMatch.index + amountMatch[0].length,
    )}`
      .replace(/\b(?:spent|paid|bought|purchase|purchased|rs\.?|inr|rupees)\b/gi, ' ')
      .replace(/^\s*(?:(?:on|at|for|to|in)\b|[-:])+\s*/i, '')
      .replace(/\s*(?:\b(?:on|at|for)|[-:])+\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim()

    const description = titleCase(rawDesc || 'General Expense')
    const { category } = categorizeExpense(description, merchantRules)

    const tx: Transaction = {
      id: generateTransactionId('note'),
      date: txDate,
      time: txTime,
      description,
      merchantKey: normalizeMerchantKey(description),
      amount,
      type: 'expense',
      category,
      notes: '',
      source: 'note',
      createdAt: new Date().toISOString(),
    }

    transactions.push(tx)

    const suggestion = buildRuleSuggestionIfNeeded(tx, merchantRules)
    if (suggestion && !suggestionMap.has(suggestion.merchantKey)) {
      suggestionMap.set(suggestion.merchantKey, suggestion)
    }
  }

  return {
    transactions,
    unparsedLines,
    suggestions: Array.from(suggestionMap.values()),
  }
}

/** Splits a single CSV line handling quoted commas */
function splitCsvLine(line: string): string[] {
  const result: string[] = []
  let current = ''
  let inQuotes = false

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"'
        i++
      } else {
        inQuotes = !inQuotes
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  result.push(current.trim())
  return result
}

function normalizeExpenseCategory(raw: string): ExpenseCategory | null {
  const lower = raw.toLowerCase().trim()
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

function inferType(rawType: string, description: string): TransactionType {
  const t = `${rawType} ${description}`.toLowerCase()
  if (t.includes('borrow')) return 'borrowed'
  if (t.includes('lent') || t.includes('lend')) return 'lent'
  return 'expense'
}

export function parseCsvOrStatement(
  raw: string,
  merchantRules: MerchantRules,
  defaultDate: string,
): ParseResult {
  const lines = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)

  const transactions: Transaction[] = []
  const unparsedLines: string[] = []
  const suggestionMap = new Map<string, RuleSuggestion>()

  if (lines.length === 0) {
    return { transactions, unparsedLines, suggestions: [] }
  }

  // Detect whether the first line is a CSV header
  const firstCols = splitCsvLine(lines[0]).map((c) => c.toLowerCase())
  const headerKeywords = ['date', 'amount', 'debit', 'description', 'narration', 'particulars', 'merchant']
  const hasHeader =
    firstCols.length >= 2 &&
    firstCols.some((c) => headerKeywords.some((kw) => c.includes(kw)))

  if (hasHeader) {
    const findIdx = (names: string[]) =>
      firstCols.findIndex((col) => names.some((n) => col.includes(n)))

    const dateIdx = findIdx(['date'])
    const timeIdx = findIdx(['time'])
    const descIdx = findIdx(['description', 'narration', 'particulars', 'merchant', 'shop', 'item', 'title'])
    const amountIdx = findIdx(['amount', 'debit', 'withdrawal', 'value', 'cost'])
    const typeIdx = findIdx(['type', 'mode'])
    const categoryIdx = findIdx(['category'])
    const notesIdx = findIdx(['note', 'remark', 'comment'])
    const personIdx = findIdx(['person', 'friend', 'party'])

    for (let i = 1; i < lines.length; i++) {
      const cols = splitCsvLine(lines[i])
      if (cols.every((c) => !c)) continue

      const rawDate = dateIdx >= 0 ? cols[dateIdx] ?? '' : ''
      const rawTime = timeIdx >= 0 ? cols[timeIdx] ?? '' : ''
      const rawDesc = descIdx >= 0 ? cols[descIdx] ?? '' : cols.find((c) => /[a-zA-Z]{2,}/.test(c)) ?? ''
      const rawAmount = amountIdx >= 0 ? cols[amountIdx] ?? '' : ''
      const rawType = typeIdx >= 0 ? cols[typeIdx] ?? '' : ''
      const rawCat = categoryIdx >= 0 ? cols[categoryIdx] ?? '' : ''
      const rawNotes = notesIdx >= 0 ? cols[notesIdx] ?? '' : ''
      const rawPerson = personIdx >= 0 ? cols[personIdx] ?? '' : ''

      const amount = parseAmountValue(rawAmount)
      if (!amount || !rawDesc) {
        unparsedLines.push(lines[i])
        continue
      }

      const date = parseDateFlexible(rawDate, defaultDate)
      const parsedTime = rawTime ? extractTime(rawTime).time ?? getCurrentTime24() : getCurrentTime24()
      const description = titleCase(rawDesc)
      const type = inferType(rawType, description)

      let tx: Transaction
      if (type === 'borrowed' || type === 'lent') {
        const person = titleCase(
          rawPerson ||
            description
              .replace(/^(borrowed from|lent to)\s+/i, '')
              .trim() ||
            'Friend',
        )
        tx = {
          id: generateTransactionId('csv'),
          date,
          time: parsedTime,
          description: type === 'borrowed' ? `Borrowed from ${person}` : `Lent to ${person}`,
          merchantKey: normalizeMerchantKey(person),
          amount,
          type,
          category: 'Udhaar',
          person,
          notes: rawNotes,
          settled: false,
          source: 'csv',
          createdAt: new Date().toISOString(),
        }
      } else {
        const ruleMatch = findMatchingMerchantRule(description, merchantRules)
        const explicitCat = normalizeExpenseCategory(rawCat)
        const category = ruleMatch
          ? ruleMatch.category
          : explicitCat ?? categorizeExpense(description, merchantRules).category

        tx = {
          id: generateTransactionId('csv'),
          date,
          time: parsedTime,
          description,
          merchantKey: normalizeMerchantKey(description),
          amount,
          type: 'expense',
          category,
          notes: rawNotes,
          source: 'csv',
          createdAt: new Date().toISOString(),
        }
      }

      transactions.push(tx)
      const suggestion = buildRuleSuggestionIfNeeded(tx, merchantRules)
      if (suggestion && !suggestionMap.has(suggestion.merchantKey)) {
        suggestionMap.set(suggestion.merchantKey, suggestion)
      }
    }

    return {
      transactions,
      unparsedLines,
      suggestions: Array.from(suggestionMap.values()),
    }
  }

  // Fallback: pipe-delimited, comma-delimited headerless rows, or plain statement lines
  for (const line of lines) {
    if (line.includes('|') || splitCsvLine(line).length >= 3) {
      const parts = line.includes('|')
        ? line.split('|').map((p) => p.trim())
        : splitCsvLine(line)
      const datePart = parts.find((p) => /\d{2,4}[/-]\d{1,2}[/-]\d{2,4}/.test(p)) ?? ''
      const timePart = parts.find((p) => /^\d{1,2}:\d{2}(\s*[ap]m)?$/i.test(p)) ?? ''
      const amountPart =
        [...parts]
          .reverse()
          .find(
            (p) =>
              p !== datePart &&
              p !== timePart &&
              /^(?:₹|rs\.?|inr|-|\+)?\s*[\d,]+(?:\.\d{1,2})?\s*(?:dr|cr)?$/i.test(p),
          ) ?? ''
      const descPart =
        parts.find(
          (p) =>
            p !== datePart &&
            p !== timePart &&
            p !== amountPart &&
            /[a-zA-Z]{2,}/.test(p),
        ) ?? ''
      const amount = parseAmountValue(amountPart.replace(/\b(?:dr|cr)\b/gi, ''))
      if (amount && descPart) {
        const description = titleCase(descPart)
        const type = inferType('', description)
        const date = parseDateFlexible(datePart, defaultDate)
        const parsedTime = timePart
          ? extractTime(timePart).time ?? getCurrentTime24()
          : getCurrentTime24()
        const { category } = categorizeExpense(description, merchantRules)
        const tx: Transaction = {
          id: generateTransactionId('csv'),
          date,
          time: parsedTime,
          description,
          merchantKey: normalizeMerchantKey(description),
          amount,
          type,
          category: type === 'expense' ? category : 'Udhaar',
          person: type === 'expense' ? undefined : description,
          notes: '',
          settled: type === 'expense' ? undefined : false,
          source: 'csv',
          createdAt: new Date().toISOString(),
        }
        transactions.push(tx)
        const suggestion = buildRuleSuggestionIfNeeded(tx, merchantRules)
        if (suggestion && !suggestionMap.has(suggestion.merchantKey)) {
          suggestionMap.set(suggestion.merchantKey, suggestion)
        }
        continue
      }
    }

    // Try general parser on the statement line
    const parsed = parseDailyNote(line, defaultDate, merchantRules)
    if (parsed.transactions.length > 0) {
      for (const tx of parsed.transactions) {
        tx.source = 'csv'
        transactions.push(tx)
      }
      for (const s of parsed.suggestions) {
        if (!suggestionMap.has(s.merchantKey)) {
          suggestionMap.set(s.merchantKey, s)
        }
      }
    } else {
      unparsedLines.push(line)
    }
  }

  return {
    transactions,
    unparsedLines,
    suggestions: Array.from(suggestionMap.values()),
  }
}
