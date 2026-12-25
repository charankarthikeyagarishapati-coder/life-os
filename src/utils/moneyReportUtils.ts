import { formatINR } from '../data/moneyConstants'
import type { Transaction } from '../types/money'
import { fromPaise, isExcludedFromPersonalSpend, toPaise } from './moneyCalculations'

export type DateRangePreset =
  | '7d'
  | 'this-month'
  | 'last-month'
  | '3m'
  | 'this-year'
  | 'all'

export type ReportTypeFilter =
  | 'debits-only'
  | 'debits-and-credits'
  | 'include-udhaar'

export type ReportSortOption = 'newest' | 'oldest' | 'highest'

export interface ReportSectionToggles {
  kpis: boolean
  categoryBreakdown: boolean
  topExpenses: boolean
  dailyTimeline: boolean
  fullLedger: boolean
}

export const DEFAULT_REPORT_SECTIONS: ReportSectionToggles = {
  kpis: true,
  categoryBreakdown: true,
  topExpenses: true,
  dailyTimeline: true,
  fullLedger: true,
}

export interface CustomReportFilters {
  startDate: string // YYYY-MM-DD (inclusive)
  endDate: string // YYYY-MM-DD (inclusive)
  selectedCategories: string[] // empty array = All categories
  typeFilter: ReportTypeFilter
  searchQuery: string
  sortBy: ReportSortOption
  topCount: 5 | 10
  excludeUdhaarAndTransfers?: boolean
}

export interface CategoryBreakdownRow {
  category: string
  amount: number
  count: number
  percent: number
}

export interface DailyTimelineRow {
  date: string
  debitTotal: number
  creditTotal: number
  count: number
}

export interface CustomReportResult {
  rows: Transaction[]
  totalSpent: number
  totalCredits: number
  netFlow: number // totalCredits - totalSpent (exact paise)
  txCount: number
  expenseCount: number
  daySpan: number
  dailyAverage: number
  largestExpense: Transaction | null
  categoryBreakdown: CategoryBreakdownRow[]
  topExpenses: Transaction[]
  dailyTimeline: DailyTimelineRow[]
  udhaarGiven: number
  udhaarTakenOrRepaid: number
  transfers: number
  pendingMiscCount: number
  pendingMiscTotal: number
}

function formatLocalISO(dt: Date): string {
  const y = dt.getFullYear()
  const m = String(dt.getMonth() + 1).padStart(2, '0')
  const d = String(dt.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getPresetDateRange(
  preset: DateRangePreset,
  transactions: Transaction[],
  today = new Date(),
): { startDate: string; endDate: string } {
  const endDate = formatLocalISO(today)
  switch (preset) {
    case '7d': {
      const start = new Date(today)
      start.setDate(start.getDate() - 6)
      return { startDate: formatLocalISO(start), endDate }
    }
    case 'this-month': {
      const start = new Date(today.getFullYear(), today.getMonth(), 1)
      return { startDate: formatLocalISO(start), endDate }
    }
    case 'last-month': {
      const start = new Date(today.getFullYear(), today.getMonth() - 1, 1)
      const end = new Date(today.getFullYear(), today.getMonth(), 0)
      return { startDate: formatLocalISO(start), endDate: formatLocalISO(end) }
    }
    case '3m': {
      const start = new Date(today)
      start.setMonth(start.getMonth() - 3)
      start.setDate(start.getDate() + 1)
      return { startDate: formatLocalISO(start), endDate }
    }
    case 'this-year': {
      const start = new Date(today.getFullYear(), 0, 1)
      return { startDate: formatLocalISO(start), endDate }
    }
    case 'all':
    default: {
      const dates = transactions
        .map((t) => t.date)
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort()
      return {
        startDate: dates[0] ?? endDate,
        endDate: dates[dates.length - 1] ?? endDate,
      }
    }
  }
}

function inclusiveDayCount(startISO: string, endISO: string): number {
  const s = new Date(`${startISO}T00:00:00`).getTime()
  const e = new Date(`${endISO}T00:00:00`).getTime()
  if (!Number.isFinite(s) || !Number.isFinite(e) || e < s) return 1
  return Math.max(1, Math.round((e - s) / 86_400_000) + 1)
}

/**
 * Pure single-source-of-truth custom date-range report builder.
 * Uses integer paise math (`toPaise` / `fromPaise`) throughout — zero float drift.
 */
export function computeCustomReport(
  transactions: Transaction[],
  filters: CustomReportFilters,
): CustomReportResult {
  const q = filters.searchQuery.trim().toLowerCase()
  const catFilterSet = new Set(
    filters.selectedCategories.map((c) => c.toLowerCase()),
  )

  const filtered = transactions.filter((tx) => {
    // Inclusive date bounds
    if (filters.startDate && tx.date < filters.startDate) return false
    if (filters.endDate && tx.date > filters.endDate) return false

    // Type filter
    if (filters.typeFilter === 'debits-only' && tx.type !== 'expense') {
      return false
    }
    if (
      filters.typeFilter === 'debits-and-credits' &&
      tx.type !== 'expense' &&
      tx.type !== 'credit'
    ) {
      return false
    }

    // Category filter (applies to expenses; Udhaar/credit kept if included in typeFilter)
    if (catFilterSet.size > 0) {
      if (tx.type === 'expense' && !catFilterSet.has(tx.category.toLowerCase())) {
        return false
      }
      if (tx.type !== 'expense' && !catFilterSet.has('udhaar')) {
        return false
      }
    }

    // Keyword / merchant search
    if (q) {
      const hay = `${tx.description} ${tx.notes ?? ''} ${tx.refId ?? ''} ${tx.category} ${tx.person ?? ''}`.toLowerCase()
      if (!hay.includes(q)) return false
    }

    return true
  })

  // Sort rows
  const rows = [...filtered].sort((a, b) => {
    if (filters.sortBy === 'oldest') {
      return `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)
    }
    if (filters.sortBy === 'highest') {
      return toPaise(b.amount) - toPaise(a.amount)
    }
    return `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`)
  })

  const excludeNonPersonal = filters.excludeUdhaarAndTransfers ?? true
  let spentPaise = 0
  let creditPaise = 0
  let udhaarGivenPaise = 0
  let udhaarTakenOrRepaidPaise = 0
  let transfersPaise = 0
  let pendingMiscCount = 0
  let pendingMiscPaise = 0
  let expenseCount = 0
  let largestExpense: Transaction | null = null
  const catMap = new Map<string, { paise: number; count: number }>()
  const dayMap = new Map<string, { debitPaise: number; creditPaise: number; count: number }>()
  const expensesOnly: Transaction[] = []

  // Also scan date-range transactions (ignoring type filter) for Udhaar / Transfers & pending Misc
  for (const tx of transactions) {
    if (filters.startDate && tx.date < filters.startDate) continue
    if (filters.endDate && tx.date > filters.endDate) continue
    const p = toPaise(tx.amount)
    if (
      tx.category === 'Miscellaneous' &&
      tx.reviewStatus !== 'clarified' &&
      (!tx.transactionKind || tx.transactionKind === 'expense')
    ) {
      pendingMiscCount += 1
      pendingMiscPaise += p
    }
    if (
      tx.transactionKind === 'family_transfer' ||
      tx.transactionKind === 'self_transfer' ||
      tx.category === 'Transfer'
    ) {
      transfersPaise += p
    } else if (
      tx.type === 'lent' ||
      tx.transactionKind === 'lend' ||
      tx.transactionKind === 'repayment_given'
    ) {
      udhaarGivenPaise += p
    } else if (
      tx.type === 'borrowed' ||
      tx.transactionKind === 'borrow' ||
      tx.transactionKind === 'repayment_received'
    ) {
      udhaarTakenOrRepaidPaise += p
    }
  }

  for (const tx of rows) {
    const p = toPaise(tx.amount)
    const dayEntry = dayMap.get(tx.date) ?? {
      debitPaise: 0,
      creditPaise: 0,
      count: 0,
    }
    dayEntry.count += 1

    const excluded = excludeNonPersonal && isExcludedFromPersonalSpend(tx)
    if (tx.type === 'expense' && !excluded) {
      spentPaise += p
      expenseCount += 1
      expensesOnly.push(tx)
      dayEntry.debitPaise += p
      if (!largestExpense || p > toPaise(largestExpense.amount)) {
        largestExpense = tx
      }
      const curCat = catMap.get(tx.category) ?? { paise: 0, count: 0 }
      curCat.paise += p
      curCat.count += 1
      catMap.set(tx.category, curCat)
    } else if (tx.type === 'credit') {
      creditPaise += p
      dayEntry.creditPaise += p
    }

    dayMap.set(tx.date, dayEntry)
  }

  const daySpan = inclusiveDayCount(filters.startDate, filters.endDate)
  const dailyAvgPaise = Math.round(spentPaise / daySpan)

  const categoryBreakdown: CategoryBreakdownRow[] = Array.from(catMap.entries())
    .map(([category, info]) => ({
      category,
      amount: fromPaise(info.paise),
      count: info.count,
      percent: spentPaise > 0 ? (info.paise / spentPaise) * 100 : 0,
    }))
    .sort((a, b) => toPaise(b.amount) - toPaise(a.amount))

  const topExpenses = [...expensesOnly]
    .sort((a, b) => toPaise(b.amount) - toPaise(a.amount))
    .slice(0, filters.topCount)

  const dailyTimeline: DailyTimelineRow[] = Array.from(dayMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, info]) => ({
      date,
      debitTotal: fromPaise(info.debitPaise),
      creditTotal: fromPaise(info.creditPaise),
      count: info.count,
    }))

  return {
    rows,
    totalSpent: fromPaise(spentPaise),
    totalCredits: fromPaise(creditPaise),
    netFlow: fromPaise(creditPaise - spentPaise),
    txCount: rows.length,
    expenseCount,
    daySpan,
    dailyAverage: fromPaise(dailyAvgPaise),
    largestExpense,
    categoryBreakdown,
    topExpenses,
    dailyTimeline,
    udhaarGiven: fromPaise(udhaarGivenPaise),
    udhaarTakenOrRepaid: fromPaise(udhaarTakenOrRepaidPaise),
    transfers: fromPaise(transfersPaise),
    pendingMiscCount,
    pendingMiscTotal: fromPaise(pendingMiscPaise),
  }
}

/** RFC-4180 field escaper. */
export function escapeCsvField(value: string | number | undefined | null): string {
  const str = value === undefined || value === null ? '' : String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildReportCsv(
  report: CustomReportResult,
  startDate: string,
  endDate: string,
): string {
  const lines: string[] = [
    ['LifeOS Money Manager Report', `${startDate} to ${endDate}`]
      .map(escapeCsvField)
      .join(','),
    ['Total Spent (INR)', report.totalSpent.toFixed(2)].map(escapeCsvField).join(','),
    ['Total Credits (INR)', report.totalCredits.toFixed(2)]
      .map(escapeCsvField)
      .join(','),
    ['Net Flow (INR)', report.netFlow.toFixed(2)].map(escapeCsvField).join(','),
    ['Transaction Count', report.txCount].map(escapeCsvField).join(','),
    ['Daily Average (INR)', report.dailyAverage.toFixed(2)]
      .map(escapeCsvField)
      .join(','),
    ...(report.pendingMiscCount > 0
      ? [
          [
            'Note',
            `${report.pendingMiscCount} unclarified Miscellaneous transactions (${report.pendingMiscTotal.toFixed(2)} INR) remain in this range.`,
          ]
            .map(escapeCsvField)
            .join(','),
        ]
      : []),
    '',
    ['Date', 'Time', 'Ref ID / UTR', 'Description', 'Category', 'Type', 'Amount (INR)', 'Notes']
      .map(escapeCsvField)
      .join(','),
  ]

  for (const tx of report.rows) {
    lines.push(
      [
        tx.date,
        tx.time,
        tx.refId ?? '',
        tx.description,
        tx.category,
        tx.type,
        tx.amount.toFixed(2),
        tx.notes ?? '',
      ]
        .map(escapeCsvField)
        .join(','),
    )
  }

  return lines.join('\r\n')
}

export function buildReportTextSummary(
  report: CustomReportResult,
  startDate: string,
  endDate: string,
): string {
  const topCats = report.categoryBreakdown
    .slice(0, 5)
    .map(
      (c) => `• ${c.category}: ${formatINR(c.amount)} (${c.percent.toFixed(1)}%)`,
    )
    .join('\n')

  const largest = report.largestExpense
    ? `\nLargest: ${report.largestExpense.description} (${formatINR(
        report.largestExpense.amount,
      )})`
    : ''

  return [
    `LifeOS Expense Report (${startDate} to ${endDate})`,
    `Total Spent: ${formatINR(report.totalSpent)} (${report.expenseCount} debits)`,
    `Daily Average: ${formatINR(report.dailyAverage)}/day`,
    report.totalCredits > 0 ? `Credits: ${formatINR(report.totalCredits)}` : null,
    largest || null,
    topCats ? `\nCategory Breakdown:\n${topCats}` : null,
  ]
    .filter(Boolean)
    .join('\n')
}
