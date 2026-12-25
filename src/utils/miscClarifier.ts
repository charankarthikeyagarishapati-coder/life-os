import { normalizeMerchantKey, titleCase } from '../services/moneyParser'
import type {
  ExpenseCategory,
  Transaction,
  TransactionKind,
} from '../types/money'
import { fromPaise, toPaise } from './moneyCalculations'

const COUNTERPARTY_HINTS_KEY = 'lifeos.money.counterpartyHints.v1'

export interface ClarifyShortcut {
  key: string
  category: ExpenseCategory
  label: string
}

export const CLARIFY_EXPENSE_SHORTCUTS: ClarifyShortcut[] = [
  { key: '1', category: 'Food', label: 'Food' },
  { key: '2', category: 'Petrol / Fuel', label: 'Petrol / Fuel' },
  { key: '3', category: 'Travel', label: 'Travel' },
  { key: '4', category: 'Groceries', label: 'Groceries' },
  { key: '5', category: 'Bills / Recharge', label: 'Bills / Recharge' },
  { key: '6', category: 'College / Hostel', label: 'College / Hostel' },
  { key: '7', category: 'Shopping', label: 'Shopping' },
  { key: '8', category: 'Entertainment', label: 'Entertainment' },
  { key: '9', category: 'Health', label: 'Health' },
  { key: '0', category: 'Education', label: 'Education' },
]

export interface CounterpartyHint {
  kind: TransactionKind
  category: string
  count: number
  updatedAt: string
}

export type CounterpartyHintsMap = Record<string, CounterpartyHint>

export interface ClarificationSuggestion {
  label: string
  kind: TransactionKind
  category: string
  confidenceReason: string
}

export function loadCounterpartyHints(): CounterpartyHintsMap {
  try {
    if (typeof localStorage === 'undefined') return {}
    const raw = localStorage.getItem(COUNTERPARTY_HINTS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as CounterpartyHintsMap) : {}
  } catch {
    return {}
  }
}

export function saveCounterpartyHint(
  counterpartyName: string,
  kind: TransactionKind,
  category: string,
): void {
  try {
    if (typeof localStorage === 'undefined') return
    const key = normalizeCounterpartyKey(counterpartyName)
    if (!key) return
    const map = loadCounterpartyHints()
    const existing = map[key]
    const nextCount =
      existing && existing.kind === kind && existing.category === category
        ? existing.count + 1
        : 1
    map[key] = {
      kind,
      category,
      count: nextCount,
      updatedAt: new Date().toISOString(),
    }
    localStorage.setItem(COUNTERPARTY_HINTS_KEY, JSON.stringify(map))
  } catch {
    // Ignore storage quota issues
  }
}

export function normalizeCounterpartyKey(raw: string): string {
  return normalizeMerchantKey(raw)
    .replace(/\b(?:dr|cr|upi|imps|neft|rtgs|mobft)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

const BANK_PREFIX_PATTERN =
  /^(?:upiar|upiab|upip2p|upip2m|upi|imps|neft|rtgs|mobft|pos|ach|nach|ecs|atm|bil|inb|mb)[\s/:_-]*/i

const BANK_CODE_TOKEN_PATTERN =
  /^(?:dr|cr|p2a|p2m|p2p|sbin|hdfc|icic|utib|ubin|kkbk|yesb|pytm|barB|cbin|cnrb|idib|ioba|punj|bkid|fdrl|indb|ibkl|psib|sibl|tmbl|ubin0\w*|sbin0\w*|hdfc0\w*|icic0\w*|utib0\w*|kkbk0\w*|yesb0\w*|paytm|upi|payment|na|transfer)$/i

/**
 * Cleanly extracts a readable merchant or counterparty name from Indian UPI,
 * Union Bank (`UPIAR/4323.../DR/NAME/...`), IMPS, and NEFT remarks.
 */
export function extractCounterpartyName(remarks: string): string {
  if (!remarks || !remarks.trim()) return 'Unknown'

  let cleaned = remarks.trim()
  // Remove leading protocol prefixes iteratively
  for (let i = 0; i < 3; i++) {
    const next = cleaned.replace(BANK_PREFIX_PATTERN, '')
    if (next === cleaned) break
    cleaned = next
  }

  // Split on common bank narration delimiters
  const parts = cleaned
    .split(/[/:|;]+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)

  const candidates: string[] = []
  for (const part of parts) {
    // Strip UPI handles like name@okaxis -> name
    const withoutHandle = part.includes('@')
      ? part.split('@')[0].replace(/[._-]+/g, ' ').trim()
      : part

    // Skip pure numbers, UTRs, masked accounts (XXXX1234), or bank tokens
    if (!withoutHandle) continue
    if (/^[\d\s*#+-]+$/.test(withoutHandle)) continue
    if (/^x{2,}\d*$/i.test(withoutHandle)) continue
    if (/^[a-z]{4}0[a-z0-9]{6}$/i.test(withoutHandle)) continue // IFSC code
    if (BANK_CODE_TOKEN_PATTERN.test(withoutHandle.toLowerCase())) continue
    if (/^(?:s|t)\d{7,}$/i.test(withoutHandle)) continue // Union Bank S-ref ID

    // Drop trailing embedded long numeric IDs / city codes cleanly
    const stripped = withoutHandle
      .replace(/\b\d{6,}\b/g, ' ')
      .replace(/\b(?:dr|cr|payment|paid|via|from|to|hyd|hyderabad|blr|bangalore|mum|del|in)\b/gi, (match, _offset, full) => {
        // Only strip generic noise words when there is other meaningful text
        return full.trim().length > match.length + 2 ? ' ' : match
      })
      .replace(/\s+/g, ' ')
      .trim()

    if (stripped.length >= 2 && /[a-zA-Z]{2,}/.test(stripped)) {
      candidates.push(stripped)
    }
  }

  const chosen = candidates[0] ?? cleaned.replace(/\b\d{6,}\b/g, ' ').replace(/\s+/g, ' ').trim()
  if (!chosen) return 'Unknown'
  return titleCase(chosen.slice(0, 42).toLowerCase())
}

/**
 * Returns true if a transaction is a `Miscellaneous` entry awaiting clarification.
 * Missing `reviewStatus` counts as pending.
 */
export function isPendingMiscTransaction(
  tx: Transaction,
  includeSkipped = false,
): boolean {
  if (tx.category !== 'Miscellaneous') return false
  if (tx.reviewStatus === 'clarified') return false
  if (tx.reviewStatus === 'skipped' && !includeSkipped) return false
  // Skip already-resolved transfer/udhaar rows even if category stayed Miscellaneous
  if (
    tx.transactionKind &&
    tx.transactionKind !== 'expense'
  ) {
    return false
  }
  return true
}

const KEYWORD_SUGGESTIONS: Array<{
  pattern: RegExp
  kind: TransactionKind
  category: string
  label: string
}> = [
  {
    pattern: /\b(?:petrol|diesel|fuel|hpcl|iocl|bpcl|bharat\s*petro|indian\s*oil|shell|pump)\b/i,
    kind: 'expense',
    category: 'Petrol / Fuel',
    label: 'Usually Petrol / Fuel',
  },
  {
    pattern: /\b(?:zomato|swiggy|tiffin|chai|tea|coffee|canteen|mess|biryani|dosa|idli|pizza|burger|bakery|snacks?|hotel|restaurant|cafe|juice|ice\s*cream|manchuria|lunch|dinner|breakfast)\b/i,
    kind: 'expense',
    category: 'Food',
    label: 'Usually Food',
  },
  {
    pattern: /\b(?:uber|ola|rapido|metro|bus|train|irctc|redbus|auto|cab|toll|fastag|flight|ticket)\b/i,
    kind: 'expense',
    category: 'Travel',
    label: 'Usually Travel',
  },
  {
    pattern: /\b(?:dmart|bigbasket|blinkit|zepto|instamart|grocery|groceries|kirana|supermarket|vegetables?|milk|dairy|reliance\s*smart|more\s*store)\b/i,
    kind: 'expense',
    category: 'Groceries',
    label: 'Usually Groceries',
  },
  {
    pattern: /\b(?:jio|airtel|vi\b|vodafone|bsnl|recharge|bill|electricity|bescom|tsspdcl|broadband|wifi|gas|water\s*bill|dth|postpaid|prepaid)\b/i,
    kind: 'expense',
    category: 'Bills / Recharge',
    label: 'Usually Bills / Recharge',
  },
  {
    pattern: /\b(?:college|hostel|tuition|exam\s*fee|fees?|semester|university|campus|library|pg\s*rent|room\s*rent)\b/i,
    kind: 'expense',
    category: 'College / Hostel',
    label: 'Usually College / Hostel',
  },
  {
    pattern: /\b(?:amazon|flipkart|myntra|ajio|meesho|nykaa|zudio|mall|shopping|clothes|shoes|electronics)\b/i,
    kind: 'expense',
    category: 'Shopping',
    label: 'Usually Shopping',
  },
  {
    pattern: /\b(?:movie|bookmyshow|netflix|spotify|prime|hotstar|youtube|badminton|turf|game|cinema|pvr|inox|concert)\b/i,
    kind: 'expense',
    category: 'Entertainment',
    label: 'Usually Entertainment',
  },
  {
    pattern: /\b(?:pharmacy|apollo|medplus|medical|clinic|hospital|doctor|medicine|health|tablet|lab\s*test)\b/i,
    kind: 'expense',
    category: 'Health',
    label: 'Usually Health',
  },
  {
    pattern: /\b(?:udemy|coursera|books?|stationery|xerox|printout|notebook|pen|pencil|course|class|notes)\b/i,
    kind: 'expense',
    category: 'Education',
    label: 'Usually Education',
  },
  {
    pattern: /\b(?:refund|cashback|salary|stipend|scholarship|dividend|interest)\b/i,
    kind: 'income',
    category: 'Income / Refund',
    label: 'Looks like Income / Refund',
  },
]

/**
 * Deterministic clarification suggestion using:
 * 1. Past user clarifications / persisted counterparty hints (never auto-applies blindly!)
 * 2. Merchant keyword rules for Indian student/daily spends
 */
export function suggestClarification(
  tx: Transaction,
  history: Transaction[],
  hints: CounterpartyHintsMap = {},
): ClarificationSuggestion | null {
  const counterparty = tx.counterpartyName || extractCounterpartyName(tx.description)
  const key = normalizeCounterpartyKey(counterparty)

  // 1. Check past clarified transactions in memory
  if (key && key !== 'unknown') {
    const counts = new Map<string, { kind: TransactionKind; category: string; count: number }>()
    for (const h of history) {
      if (h.id === tx.id || h.reviewStatus !== 'clarified') continue
      const hKey = normalizeCounterpartyKey(
        h.counterpartyName || h.person || extractCounterpartyName(h.description),
      )
      if (!hKey || hKey !== key) continue
      const kind: TransactionKind = h.transactionKind ?? (h.type === 'lent' ? 'lend' : h.type === 'borrowed' ? 'borrow' : 'expense')
      const sig = `${kind}|${h.category}`
      const cur = counts.get(sig) ?? { kind, category: h.category, count: 0 }
      cur.count += 1
      counts.set(sig, cur)
    }

    const top = Array.from(counts.values()).sort((a, b) => b.count - a.count)[0]
    if (top) {
      const displayLabel =
        top.kind === 'lend'
          ? 'Lend'
          : top.kind === 'borrow'
            ? 'Borrow'
            : top.kind === 'family_transfer'
              ? 'Family / Self-Transfer'
              : top.category
      return {
        label: `Previously ${displayLabel} (${top.count}x)`,
        kind: top.kind,
        category: top.category,
        confidenceReason: `Matched ${top.count} past clarified transaction${top.count === 1 ? '' : 's'} with ${counterparty}`,
      }
    }

    // 2. Check persisted lightweight hint map
    const persisted = hints[key]
    if (persisted) {
      const displayLabel =
        persisted.kind === 'lend'
          ? 'Lend'
          : persisted.kind === 'borrow'
            ? 'Borrow'
            : persisted.category
      return {
        label: `Usually ${displayLabel}`,
        kind: persisted.kind,
        category: persisted.category,
        confidenceReason: `Saved preference from previous clarification`,
      }
    }
  }

  // 3. Deterministic merchant keyword heuristics
  const haystack = `${tx.description} ${counterparty}`
  for (const rule of KEYWORD_SUGGESTIONS) {
    if (rule.pattern.test(haystack)) {
      if (rule.kind === 'income' && tx.type !== 'credit') continue
      return {
        label: rule.label,
        kind: rule.kind,
        category: rule.category,
        confidenceReason: `Keyword match in bank remark`,
      }
    }
  }

  return null
}

export interface SplitPartInput {
  amount: number // INR
  kind: TransactionKind
  category: ExpenseCategory
  person?: string
  note?: string
}

export interface ClarificationDecision {
  transactionId: string
  kind: TransactionKind
  category: ExpenseCategory
  counterpartyName: string
  clarificationNote?: string
  dueDate?: string
  /** Optional open Udhaar ID to mark settled when kind is repayment_given/repayment_received */
  settleUdhaarId?: string
  reviewStatus?: 'clarified' | 'skipped'
  splitParts?: SplitPartInput[]
}

export interface ClarificationUndoEntry {
  transactionId: string
  originalTx: Transaction
  createdIds: string[]
  previousSettledState?: { id: string; settled: boolean | undefined; notes: string }
  deltaSpentPaise: number
  udhaarMovedPaise: number
  wasReclassified: boolean
}

export interface ApplyClarificationResult {
  nextTransactions: Transaction[]
  undoEntry: ClarificationUndoEntry
  error?: string
}

function makeClarifyId(prefix: string): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
}

function mapKindToTransactionFields(
  kind: TransactionKind,
  category: ExpenseCategory,
  counterparty: string,
  originalType: Transaction['type'],
): {
  type: Transaction['type']
  category: Transaction['category']
  person?: string
  settled?: boolean
} {
  switch (kind) {
    case 'lend':
      return { type: 'lent', category: 'Udhaar', person: counterparty, settled: false }
    case 'borrow':
      return { type: 'borrowed', category: 'Udhaar', person: counterparty, settled: false }
    case 'repayment_given':
      return { type: 'lent', category: 'Udhaar', person: counterparty, settled: true }
    case 'repayment_received':
      return { type: 'borrowed', category: 'Udhaar', person: counterparty, settled: true }
    case 'family_transfer':
    case 'self_transfer':
      return {
        type: originalType === 'credit' ? 'credit' : 'expense',
        category: 'Transfer',
        person: counterparty,
      }
    case 'reimbursement':
      return {
        type: 'credit',
        category: category || 'Miscellaneous',
        person: counterparty,
      }
    case 'income':
      return {
        type: 'credit',
        category: 'Income / Refund',
        person: counterparty,
      }
    case 'expense':
    default:
      return {
        type: 'expense',
        category,
      }
  }
}

function isPersonalExpenseCounted(tx: Transaction): boolean {
  if (tx.type !== 'expense') return false
  if (
    tx.transactionKind === 'family_transfer' ||
    tx.transactionKind === 'self_transfer' ||
    tx.transactionKind === 'lend' ||
    tx.transactionKind === 'borrow' ||
    tx.transactionKind === 'repayment_given' ||
    tx.transactionKind === 'repayment_received' ||
    tx.transactionKind === 'reimbursement' ||
    tx.transactionKind === 'income'
  ) {
    return false
  }
  return true
}

/**
 * Pure deterministic clarification transition preserving exact integer paise math
 * and synchronizing linked Udhaar records (including split transactions!).
 */
export function applyClarification(
  transactions: Transaction[],
  decision: ClarificationDecision,
): ApplyClarificationResult {
  const targetIdx = transactions.findIndex((t) => t.id === decision.transactionId)
  if (targetIdx < 0) {
    return {
      nextTransactions: transactions,
      undoEntry: {
        transactionId: decision.transactionId,
        originalTx: transactions[0],
        createdIds: [],
        deltaSpentPaise: 0,
        udhaarMovedPaise: 0,
        wasReclassified: false,
      },
      error: 'Transaction not found.',
    }
  }

  const originalTx = transactions[targetIdx]
  const origPaise = toPaise(originalTx.amount)
  const wasCountedAsSpend = isPersonalExpenseCounted(originalTx)
  const prevSpentPaise = wasCountedAsSpend ? origPaise : 0
  const counterparty =
    decision.counterpartyName.trim() || extractCounterpartyName(originalTx.description)

  // Skip transition
  if (decision.reviewStatus === 'skipped') {
    const updated: Transaction = { ...originalTx, reviewStatus: 'skipped' }
    const next = [...transactions]
    next[targetIdx] = updated
    return {
      nextTransactions: next,
      undoEntry: {
        transactionId: originalTx.id,
        originalTx,
        createdIds: [],
        deltaSpentPaise: 0,
        udhaarMovedPaise: 0,
        wasReclassified: false,
      },
    }
  }

  // SPLIT TRANSACTION MODE (exact paise conservation!)
  if (decision.splitParts && decision.splitParts.length >= 2) {
    const sumPaise = decision.splitParts.reduce((s, p) => s + toPaise(p.amount), 0)
    if (sumPaise !== origPaise) {
      return {
        nextTransactions: transactions,
        undoEntry: {
          transactionId: originalTx.id,
          originalTx,
          createdIds: [],
          deltaSpentPaise: 0,
          udhaarMovedPaise: 0,
          wasReclassified: false,
        },
        error: `Split parts must equal ${fromPaise(origPaise).toFixed(2)} (remaining: ${fromPaise(origPaise - sumPaise).toFixed(2)}).`,
      }
    }

    const splitGroupId = makeClarifyId('split')
    const children: Transaction[] = decision.splitParts.map((part, idx) => {
      const partPerson = part.person?.trim() || counterparty
      const mapped = mapKindToTransactionFields(
        part.kind,
        part.category,
        partPerson,
        originalTx.type,
      )
      const isUdhaar =
        part.kind === 'lend' ||
        part.kind === 'borrow' ||
        part.kind === 'repayment_given' ||
        part.kind === 'repayment_received'
      const childId = idx === 0 ? originalTx.id : makeClarifyId('split-part')
      return {
        ...originalTx,
        id: childId,
        amount: fromPaise(toPaise(part.amount)),
        type: mapped.type,
        category: mapped.category,
        person: mapped.person,
        settled: mapped.settled,
        // Preserve original refId on first child so re-importing bank CSV still deduplicates parent
        refId: idx === 0 ? originalTx.refId : undefined,
        counterpartyName: partPerson,
        linkedUdhaarId: isUdhaar ? childId : undefined,
        splitGroupId,
        reviewStatus: 'clarified',
        transactionKind: part.kind,
        clarificationNote: part.note?.trim() || decision.clarificationNote?.trim() || undefined,
      }
    })

    const nextSpentPaise = children
      .filter(isPersonalExpenseCounted)
      .reduce((s, c) => s + toPaise(c.amount), 0)
    const udhaarMovedPaise = children
      .filter((c) => c.type === 'lent' || c.type === 'borrowed')
      .reduce((s, c) => s + toPaise(c.amount), 0)

    const next = [...transactions]
    next.splice(targetIdx, 1, ...children)

    return {
      nextTransactions: next,
      undoEntry: {
        transactionId: originalTx.id,
        originalTx,
        createdIds: children.slice(1).map((c) => c.id),
        deltaSpentPaise: nextSpentPaise - prevSpentPaise,
        udhaarMovedPaise,
        wasReclassified: true,
      },
    }
  }

  // SINGLE TRANSACTION CLARIFICATION
  const mapped = mapKindToTransactionFields(
    decision.kind,
    decision.category,
    counterparty,
    originalTx.type,
  )
  const isUdhaar =
    decision.kind === 'lend' ||
    decision.kind === 'borrow' ||
    decision.kind === 'repayment_given' ||
    decision.kind === 'repayment_received'

  const noteSuffixParts: string[] = []
  if (decision.clarificationNote?.trim()) {
    noteSuffixParts.push(decision.clarificationNote.trim())
  }
  if (decision.dueDate) {
    noteSuffixParts.push(`Due: ${decision.dueDate}`)
  }

  const updated: Transaction = {
    ...originalTx,
    type: mapped.type,
    category: mapped.category,
    person: mapped.person,
    settled: mapped.settled,
    counterpartyName: counterparty,
    linkedUdhaarId: isUdhaar ? originalTx.id : undefined,
    reviewStatus: 'clarified',
    transactionKind: decision.kind,
    clarificationNote:
      noteSuffixParts.length > 0
        ? noteSuffixParts.join(' · ')
        : originalTx.clarificationNote,
  }

  const next = [...transactions]
  next[targetIdx] = updated

  let previousSettledState: ClarificationUndoEntry['previousSettledState']
  if (
    decision.settleUdhaarId &&
    (decision.kind === 'repayment_given' || decision.kind === 'repayment_received')
  ) {
    const matchIdx = next.findIndex((t) => t.id === decision.settleUdhaarId)
    if (matchIdx >= 0) {
      previousSettledState = {
        id: next[matchIdx].id,
        settled: next[matchIdx].settled,
        notes: next[matchIdx].notes,
      }
      next[matchIdx] = {
        ...next[matchIdx],
        settled: true,
        notes: next[matchIdx].notes
          ? `${next[matchIdx].notes} · Settled via ${originalTx.date}`
          : `Settled via ${originalTx.date}`,
      }
      updated.linkedUdhaarId = next[matchIdx].id
    }
  }

  const nextSpentPaise = isPersonalExpenseCounted(updated) ? origPaise : 0
  const udhaarMovedPaise =
    updated.type === 'lent' || updated.type === 'borrowed' ? origPaise : 0

  return {
    nextTransactions: next,
    undoEntry: {
      transactionId: originalTx.id,
      originalTx,
      createdIds: [],
      previousSettledState,
      deltaSpentPaise: nextSpentPaise - prevSpentPaise,
      udhaarMovedPaise,
      wasReclassified: true,
    },
  }
}

/** Reverts a single clarification (or split transaction) and any settled Udhaar link cleanly. */
export function undoClarification(
  transactions: Transaction[],
  undoEntry: ClarificationUndoEntry,
): Transaction[] {
  const createdSet = new Set(undoEntry.createdIds)
  const restored = transactions
    .filter((tx) => !createdSet.has(tx.id))
    .map((tx) => {
      if (tx.id === undoEntry.transactionId) {
        return undoEntry.originalTx
      }
      if (
        undoEntry.previousSettledState &&
        tx.id === undoEntry.previousSettledState.id
      ) {
        return {
          ...tx,
          settled: undoEntry.previousSettledState.settled,
          notes: undoEntry.previousSettledState.notes,
        }
      }
      return tx
    })
  return restored
}
