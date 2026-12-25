import { getMonthDaysInfo } from '../data/moneyConstants'
import type {
  BudgetStatusItem,
  CategoryBudgets,
  Transaction,
} from '../types/money'

/** Convert rupees to exact integer paise to prevent IEEE-754 floating-point drift. */
export function toPaise(amount: number): number {
  if (!Number.isFinite(amount)) return 0
  return Math.round(amount * 100)
}

/** Convert integer paise back to exact 2-decimal rupees. */
export function fromPaise(paise: number): number {
  return Math.round(paise) / 100
}

/** Round any INR amount strictly to 2 decimal places. */
export function roundINR(amount: number): number {
  return fromPaise(toPaise(amount))
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Extracts a 12-digit UPI UTR / reference number if present in a description or ref string.
 */
export function extractUtrRef(text: string): string | null {
  if (!text) return null
  const labeled = /\b(?:utr|ref|rrn|upi)[\s:/#-]*(\d{12})\b/i.exec(text)
  if (labeled) return labeled[1]
  const standalone = /\b(\d{12})\b/.exec(text)
  return standalone ? standalone[1] : null
}

const IGNORED_REF_VALUES = new Set(['-', '--', 'n/a', 'na', 'null', 'none', 'undefined'])

/**
 * Normalizes any bank Transaction / Ref ID or 12-digit UPI UTR into a lowercase dedup key.
 * Handles alphanumeric bank IDs like Union Bank's `S2802797229` and `T99887766`,
 * as well as 12-digit UPI UTRs embedded inside remarks.
 */
export function normalizeRefId(raw?: string | null): string | null {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null
  const lower = trimmed.toLowerCase()
  if (IGNORED_REF_VALUES.has(lower)) return null

  const utr = extractUtrRef(trimmed)
  if (utr) return utr

  // Accept whitespace-free alphanumeric/token ref IDs with at least one digit (e.g. S2802797229)
  if (!/\s/.test(trimmed) && /^[A-Za-z0-9/_-]{4,48}$/.test(trimmed) && /\d/.test(trimmed)) {
    return lower
  }
  return null
}

function getEffectiveRefId(
  tx: Pick<Transaction, 'refId' | 'description'>,
): string | null {
  return normalizeRefId(tx.refId) ?? extractUtrRef(tx.description ?? '')
}

function getRefMatchKey(
  tx: Pick<Transaction, 'amount' | 'type'>,
  ref: string,
): string {
  return `${ref}|${toPaise(tx.amount)}|${tx.type}`
}

function getFallbackMatchKey(
  tx: Pick<Transaction, 'date' | 'description' | 'amount' | 'type'>,
): string {
  const normDate = (tx.date ?? '').trim()
  const normDesc = normalizeText(tx.description ?? '')
  return `${normDate}|desc:${normDesc}|${toPaise(tx.amount)}|${tx.type}`
}

/**
 * Deterministic deduplication fingerprint for any transaction.
 * Prioritizes normalized Ref ID / UTR (including alphanumeric bank IDs like `S2802797229`),
 * otherwise falls back to `date + normalizedDescription + exactPaise + type`.
 */
export function getTransactionFingerprint(tx: Pick<
  Transaction,
  'date' | 'description' | 'amount' | 'type' | 'refId'
>): string {
  const normDate = (tx.date ?? '').trim()
  const ref = getEffectiveRefId(tx)
  const identity = ref ? `ref:${ref}` : `desc:${normalizeText(tx.description ?? '')}`
  const paise = toPaise(tx.amount)
  return `${normDate}|${identity}|${paise}|${tx.type}`
}

export type DuplicateMatchRule =
  | 'Matched by Ref ID'
  | 'Matched by Date + Amount + Remarks'

export interface DuplicateMatchResult {
  matchedExisting: Transaction
  matchRule: DuplicateMatchRule
}

export interface DuplicateIndex {
  byRef: Map<string, Transaction>
  byFallback: Map<string, Transaction[]>
}

export function buildDuplicateIndex(transactions: Transaction[]): DuplicateIndex {
  const index: DuplicateIndex = {
    byRef: new Map(),
    byFallback: new Map(),
  }
  for (const tx of transactions) {
    registerInDuplicateIndex(index, tx)
  }
  return index
}

export function registerInDuplicateIndex(
  index: DuplicateIndex,
  tx: Transaction,
): void {
  const ref = getEffectiveRefId(tx)
  if (ref) {
    const refKey = getRefMatchKey(tx, ref)
    if (!index.byRef.has(refKey)) {
      index.byRef.set(refKey, tx)
    }
  }
  const fbKey = getFallbackMatchKey(tx)
  const bucket = index.byFallback.get(fbKey)
  if (bucket) {
    bucket.push(tx)
  } else {
    index.byFallback.set(fbKey, [tx])
  }
}

export function replaceInDuplicateIndex(
  index: DuplicateIndex,
  oldTx: Transaction,
  newTx: Transaction,
): void {
  const oldRef = getEffectiveRefId(oldTx)
  if (oldRef) {
    const oldRefKey = getRefMatchKey(oldTx, oldRef)
    if (index.byRef.get(oldRefKey)?.id === oldTx.id) {
      index.byRef.delete(oldRefKey)
    }
  }
  const oldFbKey = getFallbackMatchKey(oldTx)
  const bucket = index.byFallback.get(oldFbKey)
  if (bucket) {
    const filtered = bucket.filter((t) => t.id !== oldTx.id)
    if (filtered.length > 0) index.byFallback.set(oldFbKey, filtered)
    else index.byFallback.delete(oldFbKey)
  }
  registerInDuplicateIndex(index, newTx)
}

/**
 * Matches an incoming transaction against live existing transactions.
 * 1. Prioritizes exact normalized Ref ID / UTR (same amount & type).
 * 2. Falls back to Date + Amount + Remarks ONLY when at least one side lacks a Ref ID,
 *    so two legitimate same-day, same-amount rows with DIFFERENT Ref IDs never collide.
 */
export function findDuplicateInIndex(
  index: DuplicateIndex,
  incoming: Pick<Transaction, 'date' | 'description' | 'amount' | 'type' | 'refId'>,
): DuplicateMatchResult | null {
  const incomingRef = getEffectiveRefId(incoming)
  if (incomingRef) {
    const refMatch = index.byRef.get(getRefMatchKey(incoming, incomingRef))
    if (refMatch) {
      return {
        matchedExisting: refMatch,
        matchRule: 'Matched by Ref ID',
      }
    }
  }

  const candidates = index.byFallback.get(getFallbackMatchKey(incoming))
  if (!candidates || candidates.length === 0) return null

  for (const existing of candidates) {
    const existingRef = getEffectiveRefId(existing)
    // Both sides carry explicit distinct Ref IDs -> legitimate separate transactions!
    if (incomingRef && existingRef && incomingRef !== existingRef) {
      continue
    }
    return {
      matchedExisting: existing,
      matchRule: 'Matched by Date + Amount + Remarks',
    }
  }
  return null
}

export interface DeduplicationResult {
  unique: Transaction[]
  duplicates: Transaction[]
}

/**
 * Deduplicates transactions deterministically using Ref ID priority.
 * When two rows are duplicates, keeps the richer row (with notes, non-Miscellaneous category, or refId).
 */
export function deduplicateTransactions(
  transactions: Transaction[],
): DeduplicationResult {
  const index: DuplicateIndex = {
    byRef: new Map(),
    byFallback: new Map(),
  }
  const uniqueList: Transaction[] = []
  const duplicates: Transaction[] = []

  const richness = (tx: Transaction): number => {
    let score = 0
    if (tx.notes && tx.notes.trim().length > 0) score += 2
    if (tx.category !== 'Miscellaneous' && tx.category !== 'Udhaar') score += 2
    if (getEffectiveRefId(tx)) score += 1
    return score
  }

  for (const tx of transactions) {
    const match = findDuplicateInIndex(index, tx)
    if (!match) {
      registerInDuplicateIndex(index, tx)
      uniqueList.push(tx)
      continue
    }
    const existing = match.matchedExisting
    if (richness(tx) > richness(existing)) {
      duplicates.push(existing)
      replaceInDuplicateIndex(index, existing, tx)
      const idx = uniqueList.findIndex((u) => u.id === existing.id)
      if (idx >= 0) uniqueList[idx] = tx
      else uniqueList.push(tx)
    } else {
      duplicates.push(tx)
    }
  }

  return {
    unique: uniqueList,
    duplicates,
  }
}

export interface SuspiciousOutlier {
  transaction: Transaction
  reasons: string[]
}

const BANK_CODE_PATTERN =
  /\b(?:SL32V|SEMTX|SKWBAL|SWEEP|CLOSING\s*BAL|OPENING\s*BAL|BROUGHT\s*FORWARD|CARRIED\s*FORWARD|B\/F|C\/F)\b/i

const CREDIT_HINT_PATTERN =
  /\b(?:salary|interest\s*cr|cashback|refund|deposit|credited|received\s*from)\b/i

/** Flags likely corrupted, balance, credit-as-debit, or extreme outlier rows for review. */
export function findSuspiciousOutliers(
  transactions: Transaction[],
): SuspiciousOutlier[] {
  const flagged: SuspiciousOutlier[] = []

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue
    const reasons: string[] = []
    if (tx.amount > 25000) {
      reasons.push(`Large debit (> ₹25,000)`)
    }
    if (BANK_CODE_PATTERN.test(tx.description)) {
      reasons.push('Looks like bank metadata / balance / sweep code')
    }
    if (CREDIT_HINT_PATTERN.test(tx.description)) {
      reasons.push('Looks like an incoming credit / refund')
    }
    if (reasons.length > 0) {
      flagged.push({ transaction: tx, reasons })
    }
  }

  return flagged.sort((a, b) => b.transaction.amount - a.transaction.amount)
}

/**
 * Returns true if a transaction should be excluded from Personal Spend totals and
 * category spending breakdowns when "Exclude Udhaar & Transfers" is ON.
 */
export function isExcludedFromPersonalSpend(tx: Transaction): boolean {
  if (tx.type === 'borrowed' || tx.type === 'lent' || tx.type === 'credit') {
    return true
  }
  return (
    tx.transactionKind === 'lend' ||
    tx.transactionKind === 'borrow' ||
    tx.transactionKind === 'repayment_given' ||
    tx.transactionKind === 'repayment_received' ||
    tx.transactionKind === 'family_transfer' ||
    tx.transactionKind === 'self_transfer' ||
    tx.transactionKind === 'reimbursement' ||
    tx.transactionKind === 'income'
  )
}

export interface SpendingSlice {
  name: string
  amount: number
  paise: number
  percent: number
  count: number
}

export interface SpendingBreakdownSummary {
  personalSpend: number
  personalSpendPaise: number
  udhaarGiven: number
  udhaarTakenOrRepaid: number
  transfers: number
  creditsOrBorrow: number
  totalCashFlow: number
  categories: SpendingSlice[]
  cashFlowSlices: SpendingSlice[]
  pendingMiscCount: number
  pendingMiscTotal: number
}

/**
 * Single-source-of-truth breakdown for the Money Manager Pie Chart & Reports preview.
 * Uses exact integer paise math so `sum(categories.paise) === personalSpendPaise`.
 */
export function computeSpendingBreakdown(
  transactions: Transaction[],
  excludeUdhaarAndTransfers = true,
): SpendingBreakdownSummary {
  let personalSpendPaise = 0
  let udhaarGivenPaise = 0
  let udhaarTakenOrRepaidPaise = 0
  let transfersPaise = 0
  let creditsOrBorrowPaise = 0
  let pendingMiscCount = 0
  let pendingMiscPaise = 0

  const catMap = new Map<string, { paise: number; count: number }>()

  for (const tx of transactions) {
    const p = toPaise(tx.amount)

    // Track pending Miscellaneous count & exact total
    if (
      tx.category === 'Miscellaneous' &&
      tx.reviewStatus !== 'clarified' &&
      (!tx.transactionKind || tx.transactionKind === 'expense')
    ) {
      pendingMiscCount += 1
      pendingMiscPaise += p
    }

    const isTransfer =
      tx.transactionKind === 'family_transfer' ||
      tx.transactionKind === 'self_transfer' ||
      tx.category === 'Transfer'
    const isUdhaarGiven =
      tx.type === 'lent' ||
      tx.transactionKind === 'lend' ||
      tx.transactionKind === 'repayment_given'
    const isUdhaarTakenOrRepaid =
      tx.type === 'borrowed' ||
      tx.transactionKind === 'borrow' ||
      tx.transactionKind === 'repayment_received'
    const isCreditOrIncome =
      tx.type === 'credit' ||
      tx.transactionKind === 'reimbursement' ||
      tx.transactionKind === 'income'

    if (isTransfer) {
      transfersPaise += p
      if (excludeUdhaarAndTransfers) continue
    } else if (isUdhaarGiven) {
      udhaarGivenPaise += p
      if (excludeUdhaarAndTransfers) continue
    } else if (isUdhaarTakenOrRepaid) {
      udhaarTakenOrRepaidPaise += p
      creditsOrBorrowPaise += p
      if (excludeUdhaarAndTransfers) continue
    } else if (isCreditOrIncome) {
      creditsOrBorrowPaise += p
      if (excludeUdhaarAndTransfers) continue
    }

    personalSpendPaise += p
    const cur = catMap.get(tx.category) ?? { paise: 0, count: 0 }
    cur.paise += p
    cur.count += 1
    catMap.set(tx.category, cur)
  }

  const categories: SpendingSlice[] = Array.from(catMap.entries())
    .map(([name, info]) => ({
      name,
      amount: fromPaise(info.paise),
      paise: info.paise,
      percent: personalSpendPaise > 0 ? (info.paise / personalSpendPaise) * 100 : 0,
      count: info.count,
    }))
    .filter((s) => s.paise > 0)
    .sort((a, b) => b.paise - a.paise)

  const cashFlowRaw = [
    { name: 'Personal Spend', paise: personalSpendPaise, count: categories.reduce((s, c) => s + c.count, 0) },
    { name: 'Udhaar Given', paise: udhaarGivenPaise, count: transactions.filter((t) => t.type === 'lent' || t.transactionKind === 'lend' || t.transactionKind === 'repayment_given').length },
    { name: 'Transfers', paise: transfersPaise, count: transactions.filter((t) => t.transactionKind === 'family_transfer' || t.transactionKind === 'self_transfer' || t.category === 'Transfer').length },
    { name: 'Credits / Borrow', paise: creditsOrBorrowPaise, count: transactions.filter((t) => t.type === 'borrowed' || t.type === 'credit' || t.transactionKind === 'borrow' || t.transactionKind === 'repayment_received' || t.transactionKind === 'income' || t.transactionKind === 'reimbursement').length },
  ].filter((x) => x.paise > 0)

  const totalCashFlowPaise = cashFlowRaw.reduce((s, x) => s + x.paise, 0)
  const cashFlowSlices: SpendingSlice[] = cashFlowRaw
    .map((x) => ({
      name: x.name,
      amount: fromPaise(x.paise),
      paise: x.paise,
      percent: totalCashFlowPaise > 0 ? (x.paise / totalCashFlowPaise) * 100 : 0,
      count: x.count,
    }))
    .sort((a, b) => b.paise - a.paise)

  return {
    personalSpend: fromPaise(personalSpendPaise),
    personalSpendPaise,
    udhaarGiven: fromPaise(udhaarGivenPaise),
    udhaarTakenOrRepaid: fromPaise(udhaarTakenOrRepaidPaise),
    transfers: fromPaise(transfersPaise),
    creditsOrBorrow: fromPaise(creditsOrBorrowPaise),
    totalCashFlow: fromPaise(totalCashFlowPaise),
    categories,
    cashFlowSlices,
    pendingMiscCount,
    pendingMiscTotal: fromPaise(pendingMiscPaise),
  }
}

export interface MoneyStatsSummary {
  monthISO: string
  spentThisMonth: number
  spentAllTime: number
  expenseCountThisMonth: number
  creditTotalThisMonth: number
  categoryTotalsThisMonth: Record<string, number>
  budgetItems: BudgetStatusItem[]
  totalBudgetLimit: number
  spentInBudgetedCategories: number
  unbudgetedSpend: number
  remainingBudget: number
  budgetAlerts: BudgetStatusItem[]
  netUdhaar: number
  totalBorrowedUnsettled: number
  totalLentUnsettled: number
  top5LargestExpenses: Array<{
    id: string
    date: string
    desc: string
    amount: number
    category: string
  }>
}

/**
 * Single source of truth for all Money Manager, Overview, Budget, Chart, and AI Copilot numbers.
 * All sums use exact integer paise math and strictly exclude credits, borrowed, and lent rows.
 */
export function computeMoneyStats(
  transactions: Transaction[],
  budgets: CategoryBudgets,
  monthISO: string,
): MoneyStatsSummary {
  const { daysRemaining } = getMonthDaysInfo(monthISO)

  let spentThisMonthPaise = 0
  let spentAllTimePaise = 0
  let creditMonthPaise = 0
  let expenseCountThisMonth = 0
  const catPaiseMap = new Map<string, number>()

  let borrowedUnsettledPaise = 0
  let lentUnsettledPaise = 0

  const expenseRowsThisMonth: Transaction[] = []
  const allExpenseRows: Transaction[] = []

  for (const tx of transactions) {
    const p = toPaise(tx.amount)

    if (tx.type === 'borrowed') {
      if (!tx.settled) borrowedUnsettledPaise += p
      continue
    }
    if (tx.type === 'lent') {
      if (!tx.settled) lentUnsettledPaise += p
      continue
    }
    if (tx.type === 'credit') {
      if (tx.date.startsWith(monthISO)) creditMonthPaise += p
      continue
    }
    if (isExcludedFromPersonalSpend(tx)) {
      continue
    }

    // Valid real expense (debit)
    spentAllTimePaise += p
    allExpenseRows.push(tx)
    if (tx.date.startsWith(monthISO)) {
      spentThisMonthPaise += p
      expenseCountThisMonth += 1
      expenseRowsThisMonth.push(tx)
      catPaiseMap.set(tx.category, (catPaiseMap.get(tx.category) ?? 0) + p)
    }
  }

  const categoryTotalsThisMonth: Record<string, number> = {}
  for (const [cat, paise] of catPaiseMap.entries()) {
    categoryTotalsThisMonth[cat] = fromPaise(paise)
  }

  // Strictly calculate Remaining Budget ONLY against categories with an active budget limit
  let totalBudgetLimitPaise = 0
  let spentInBudgetedPaise = 0

  const budgetItems: BudgetStatusItem[] = Object.entries(budgets)
    .filter(([, limit]) => Number.isFinite(limit) && limit > 0)
    .map(([category, limit]) => {
      const limitPaise = toPaise(limit)
      const spentPaise = catPaiseMap.get(category) ?? 0
      totalBudgetLimitPaise += limitPaise
      spentInBudgetedPaise += spentPaise

      const percent = limitPaise > 0 ? (spentPaise / limitPaise) * 100 : 0
      const remainingPaise = limitPaise - spentPaise
      const level: BudgetStatusItem['level'] =
        percent >= 100 ? 'exceeded' : percent >= 80 ? 'approaching' : 'on-track'
      const dailyAllowance =
        remainingPaise > 0
          ? Math.floor(fromPaise(remainingPaise) / daysRemaining)
          : 0

      return {
        category,
        spent: fromPaise(spentPaise),
        limit: fromPaise(limitPaise),
        percent,
        remaining: fromPaise(remainingPaise),
        dailyAllowance,
        level,
      }
    })
    .sort((a, b) => b.percent - a.percent)

  const unbudgetedPaise = Math.max(0, spentThisMonthPaise - spentInBudgetedPaise)
  const remainingBudgetPaise = totalBudgetLimitPaise - spentInBudgetedPaise

  const sourceForTop5 =
    expenseRowsThisMonth.length > 0 ? expenseRowsThisMonth : allExpenseRows
  const top5LargestExpenses = [...sourceForTop5]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 5)
    .map((tx) => ({
      id: tx.id,
      date: tx.date,
      desc: tx.description.slice(0, 50),
      amount: roundINR(tx.amount),
      category: tx.category,
    }))

  return {
    monthISO,
    spentThisMonth: fromPaise(spentThisMonthPaise),
    spentAllTime: fromPaise(spentAllTimePaise),
    expenseCountThisMonth,
    creditTotalThisMonth: fromPaise(creditMonthPaise),
    categoryTotalsThisMonth,
    budgetItems,
    totalBudgetLimit: fromPaise(totalBudgetLimitPaise),
    spentInBudgetedCategories: fromPaise(spentInBudgetedPaise),
    unbudgetedSpend: fromPaise(unbudgetedPaise),
    remainingBudget: fromPaise(remainingBudgetPaise),
    budgetAlerts: budgetItems.filter((b) => b.level !== 'on-track'),
    netUdhaar: fromPaise(lentUnsettledPaise - borrowedUnsettledPaise),
    totalBorrowedUnsettled: fromPaise(borrowedUnsettledPaise),
    totalLentUnsettled: fromPaise(lentUnsettledPaise),
    top5LargestExpenses,
  }
}
