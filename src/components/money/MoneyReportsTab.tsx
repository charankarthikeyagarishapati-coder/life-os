import { useEffect, useMemo, useState } from 'react'
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileDown,
  Printer,
  Search,
  Sparkles,
} from 'lucide-react'
import {
  formatDisplayDate,
  formatINR,
  getCategoryMeta,
} from '../../data/moneyConstants'
import type { ExpenseCategory, Transaction } from '../../types/money'
import { downloadDirectReportPdf } from '../../utils/moneyReportPdf'
import { CategoryPieChart } from './CategoryPieChart'
import {
  DEFAULT_REPORT_SECTIONS,
  buildReportCsv,
  buildReportTextSummary,
  computeCustomReport,
  getPresetDateRange,
  type DateRangePreset,
  type ReportSectionToggles,
  type ReportSortOption,
  type ReportTypeFilter,
} from '../../utils/moneyReportUtils'

const REPORT_SECTIONS_KEY = 'lifeos.money.reportSections.v1'

interface MoneyReportsTabProps {
  transactions: Transaction[]
  availableCategories: ExpenseCategory[]
  customCategories: string[]
  initialMonth?: string | null
  excludeUdhaarAndTransfers: boolean
  onToggleExcludeUdhaarAndTransfers: (next: boolean) => void
  onOpenClarifyRange: (rangeTransactions: Transaction[]) => void
}

function getMonthDateBounds(monthIso: string): { startDate: string; endDate: string } {
  const [yStr, mStr] = monthIso.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return { startDate: `${monthIso}-01`, endDate: `${monthIso}-28` }
  }
  const lastDay = new Date(year, month, 0).getDate()
  return {
    startDate: `${monthIso}-01`,
    endDate: `${monthIso}-${String(lastDay).padStart(2, '0')}`,
  }
}

const PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: '7d', label: 'Last 7 Days' },
  { id: 'this-month', label: 'This Month' },
  { id: 'last-month', label: 'Last Month' },
  { id: '3m', label: 'Last 3 Months' },
  { id: 'this-year', label: 'This Year' },
  { id: 'all', label: 'All Time' },
]

export function MoneyReportsTab({
  transactions,
  availableCategories,
  customCategories,
  initialMonth = null,
  excludeUdhaarAndTransfers,
  onToggleExcludeUdhaarAndTransfers,
  onOpenClarifyRange,
}: MoneyReportsTabProps) {
  const [initialRange] = useState(() =>
    initialMonth
      ? getMonthDateBounds(initialMonth)
      : getPresetDateRange('this-month', transactions),
  )

  const [startDate, setStartDate] = useState(initialRange.startDate)
  const [endDate, setEndDate] = useState(initialRange.endDate)
  const [activePreset, setActivePreset] = useState<DateRangePreset | null>(
    initialMonth ? null : 'this-month',
  )
  const [selectedCategories, setSelectedCategories] = useState<string[]>([])
  const [typeFilter, setTypeFilter] = useState<ReportTypeFilter>('debits-only')
  const [searchQuery, setSearchQuery] = useState('')
  const [sortBy, setSortBy] = useState<ReportSortOption>('newest')
  const [topCount, setTopCount] = useState<5 | 10>(5)
  const [copied, setCopied] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [dismissedMiscBanner, setDismissedMiscBanner] = useState(false)
  const [generatedAt] = useState(() => new Date().toLocaleString('en-IN'))

  const [sections, setSections] = useState<ReportSectionToggles>(() => {
    try {
      const raw = localStorage.getItem(REPORT_SECTIONS_KEY)
      if (raw) {
        return { ...DEFAULT_REPORT_SECTIONS, ...(JSON.parse(raw) as Partial<ReportSectionToggles>) }
      }
    } catch {
      // Fallback to default toggles
    }
    return DEFAULT_REPORT_SECTIONS
  })

  useEffect(() => {
    try {
      localStorage.setItem(REPORT_SECTIONS_KEY, JSON.stringify(sections))
    } catch {
      // Ignore quota issues
    }
  }, [sections])

  const dateInvalid = Boolean(startDate && endDate && startDate > endDate)

  const report = useMemo(
    () =>
      dateInvalid
        ? computeCustomReport([], {
            startDate,
            endDate,
            selectedCategories,
            typeFilter,
            searchQuery,
            sortBy,
            topCount,
            excludeUdhaarAndTransfers,
          })
        : computeCustomReport(transactions, {
            startDate,
            endDate,
            selectedCategories,
            typeFilter,
            searchQuery,
            sortBy,
            topCount,
            excludeUdhaarAndTransfers,
          }),
    [
      transactions,
      startDate,
      endDate,
      selectedCategories,
      typeFilter,
      searchQuery,
      sortBy,
      topCount,
      excludeUdhaarAndTransfers,
      dateInvalid,
    ],
  )

  const rangeTransactions = useMemo(
    () =>
      transactions.filter(
        (tx) =>
          (!startDate || tx.date >= startDate) &&
          (!endDate || tx.date <= endDate),
      ),
    [transactions, startDate, endDate],
  )

  const applyPreset = (preset: DateRangePreset) => {
    const range = getPresetDateRange(preset, transactions)
    setStartDate(range.startDate)
    setEndDate(range.endDate)
    setActivePreset(preset)
  }

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat],
    )
  }

  const handleDownloadCsv = () => {
    const csv = buildReportCsv(report, startDate, endDate)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `lifeos-report-${startDate}-to-${endDate}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleCopySummary = async () => {
    const summary = buildReportTextSummary(report, startDate, endDate)
    try {
      await navigator.clipboard.writeText(summary)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Ignore clipboard failures
    }
  }

  const handleDirectPdf = async () => {
    setPdfBusy(true)
    try {
      await downloadDirectReportPdf(report, startDate, endDate, sections)
    } finally {
      setPdfBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* Controls Panel (hidden when printing) */}
      <section className="no-print space-y-4 rounded-xl border border-[#1e2634] bg-[#11161f] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Custom Date-Range Report Generator
            </h2>
            <p className="text-xs text-slate-400">
              Exact paise totals powered by the single calculation engine.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={dateInvalid || pdfBusy}
              onClick={() => void handleDirectPdf()}
              className="btn-primary inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-45"
            >
              <FileDown className="h-3.5 w-3.5" />
              {pdfBusy ? 'Generating…' : 'Direct PDF'}
            </button>
            <button
              type="button"
              disabled={dateInvalid}
              onClick={handleDownloadCsv}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5 text-emerald-400" />
              Download CSV
            </button>
            <button
              type="button"
              disabled={dateInvalid}
              onClick={() => window.print()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 disabled:opacity-45"
            >
              <Printer className="h-3.5 w-3.5 text-emerald-400" />
              Print / Save PDF
            </button>
            <p className="w-full text-[10px] text-slate-400 md:hidden">
              Tip: On mobile, Direct PDF and CSV give the most consistent formatting.
            </p>
            <button
              type="button"
              disabled={dateInvalid}
              onClick={() => void handleCopySummary()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40 disabled:opacity-45"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5 text-slate-400" />
              )}
              {copied ? 'Copied' : 'Copy Summary'}
            </button>
          </div>
        </div>

        {/* Preset Pills */}
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => applyPreset(preset.id)}
              className={`rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                activePreset === preset.id
                  ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#263042] bg-[#0d1118] text-slate-300 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {/* Date & Filter Inputs */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Start Date</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value)
                setActivePreset(null)
              }}
              className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">End Date</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setEndDate(e.target.value)
                setActivePreset(null)
              }}
              className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Transaction Type</span>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as ReportTypeFilter)}
              className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            >
              <option value="debits-only">Expenses / Debits only</option>
              <option value="debits-and-credits">Debits + Credits</option>
              <option value="include-udhaar">Include Udhaar</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Sort By</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as ReportSortOption)}
              className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            >
              <option value="newest">Newest First</option>
              <option value="oldest">Oldest First</option>
              <option value="highest">Highest Amount</option>
            </select>
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-slate-400">Merchant / Keyword</span>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search remarks..."
                className="w-full rounded-lg border border-[#263042] bg-[#0d1118] py-1.5 pl-8 pr-2.5 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
              />
            </div>
          </label>
        </div>

        {dateInvalid && (
          <p className="text-xs font-medium text-red-400">
            Start Date must be on or before End Date.
          </p>
        )}

        {/* Categories Multi-Select */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-[11px] font-medium text-slate-400">
            Categories:
          </span>
          <button
            type="button"
            onClick={() => setSelectedCategories([])}
            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
              selectedCategories.length === 0
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                : 'border-[#263042] bg-[#0d1118] text-slate-400'
            }`}
          >
            All
          </button>
          {availableCategories.map((cat) => {
            const active = selectedCategories.includes(cat)
            return (
              <button
                key={cat}
                type="button"
                onClick={() => toggleCategory(cat)}
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                  active
                    ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#263042] bg-[#0d1118] text-slate-400 hover:text-slate-200'
                }`}
              >
                {cat}
              </button>
            )
          })}
        </div>

        {/* Customize Report Sections (persisted in localStorage) */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#1e2634] pt-3 text-xs text-slate-300">
          <span className="text-[11px] font-medium text-slate-400">
            Sections:
          </span>
          {(
            [
              { key: 'kpis', label: 'Summary KPIs' },
              { key: 'categoryBreakdown', label: 'Category Breakdown' },
              { key: 'topExpenses', label: 'Top Expenses' },
              { key: 'dailyTimeline', label: 'Daily Spend Timeline' },
              { key: 'fullLedger', label: 'Full Transaction Ledger' },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex cursor-pointer items-center gap-1.5"
            >
              <input
                type="checkbox"
                checked={sections[item.key]}
                onChange={(e) =>
                  setSections((prev) => ({
                    ...prev,
                    [item.key]: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 accent-emerald-500"
              />
              {item.label}
            </label>
          ))}
          {sections.topExpenses && (
            <select
              value={topCount}
              onChange={(e) => setTopCount(Number(e.target.value) === 10 ? 10 : 5)}
              aria-label="Top expenses count"
              className="rounded border border-[#263042] bg-[#0d1118] px-2 py-0.5 text-[11px] text-slate-200"
            >
              <option value={5}>Top 5</option>
              <option value={10}>Top 10</option>
            </select>
          )}
        </div>

        {/* Exclude Udhaar & Transfers toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2634] pt-3 text-xs">
          <label className="flex cursor-pointer items-center gap-2 text-slate-200">
            <input
              type="checkbox"
              checked={excludeUdhaarAndTransfers}
              onChange={(e) => onToggleExcludeUdhaarAndTransfers(e.target.checked)}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            Exclude Udhaar &amp; Transfers from Personal Spend
          </label>
          <div className="flex flex-wrap items-center gap-3 text-[11px] tabular-nums text-slate-400">
            <span>
              Udhaar Given:{' '}
              <strong className="text-green-400">{formatINR(report.udhaarGiven)}</strong>
            </span>
            <span>
              Taken / Repaid:{' '}
              <strong className="text-red-400">{formatINR(report.udhaarTakenOrRepaid)}</strong>
            </span>
            <span>
              Transfers:{' '}
              <strong className="text-slate-200">{formatINR(report.transfers)}</strong>
            </span>
          </div>
        </div>
      </section>

      {/* Non-Blocking Pre-Analysis Clarify Banner */}
      {!dateInvalid && report.pendingMiscCount > 0 && !dismissedMiscBanner && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-100">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <span>
              <strong>{report.pendingMiscCount}</strong> Miscellaneous transaction
              {report.pendingMiscCount === 1 ? '' : 's'} (
              <strong className="tabular-nums">{formatINR(report.pendingMiscTotal)}</strong>) in
              this range haven&apos;t been clarified yet.
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenClarifyRange(rangeTransactions)}
              className="rounded-lg bg-amber-400 px-3 py-1.5 font-semibold text-slate-950 hover:bg-amber-300"
            >
              Clarify 1-by-1
            </button>
            <button
              type="button"
              onClick={() => setDismissedMiscBanner(true)}
              className="rounded-lg border border-amber-400/40 px-3 py-1.5 font-medium text-amber-100 hover:bg-amber-500/20"
            >
              Keep as-is for now
            </button>
          </div>
        </div>
      )}

      {!dateInvalid && report.pendingMiscCount === 0 && report.rows.length > 0 && (
        <div className="no-print inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
          <CheckCircle2 className="h-3.5 w-3.5" />
          All transactions clarified
        </div>
      )}

      {/* Live On-Screen & Printable A4 Report Preview */}
      <div className="print-report-sheet space-y-6 rounded-xl border border-[#1e2634] bg-[#11161f] p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[#1e2634] pb-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-50">
              LifeOS Expense Report
            </h3>
            <p className="text-xs text-slate-400">
              {formatDisplayDate(startDate)} — {formatDisplayDate(endDate)} ({report.daySpan}{' '}
              day{report.daySpan === 1 ? '' : 's'})
            </p>
          </div>
          <p className="text-[11px] text-slate-500">
            Generated {generatedAt}
          </p>
        </div>

        {/* Summary KPIs */}
        {sections.kpis && (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {[
              { label: 'Total Spent', value: formatINR(report.totalSpent) },
              { label: 'Total Credits', value: formatINR(report.totalCredits) },
              {
                label: 'Net Flow',
                value: `${report.netFlow < 0 ? '−' : ''}${formatINR(report.netFlow)}`,
              },
              { label: 'Transactions', value: String(report.txCount) },
              { label: 'Daily Average', value: formatINR(report.dailyAverage) },
              {
                label: 'Largest Expense',
                value: report.largestExpense
                  ? formatINR(report.largestExpense.amount)
                  : '—',
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-lg border border-[#1e2634] bg-[#0d1118] p-3.5"
              >
                <p className="text-[11px] text-slate-400">{kpi.label}</p>
                <p className="mt-0.5 text-lg font-semibold tabular-nums text-slate-100">
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>
        )}

        {/* Category Breakdown */}
        {sections.categoryBreakdown && (
          <div className="space-y-2.5">
            <h4 className="text-sm font-semibold text-slate-100">
              Category Breakdown
            </h4>
            {report.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-slate-400">No expenses in this range.</p>
            ) : (
              <div className="space-y-2">
                {report.categoryBreakdown.map((cat) => {
                  const meta = getCategoryMeta(cat.category, customCategories)
                  return (
                    <div key={cat.category} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-200">
                          {cat.category}{' '}
                          <span className="text-slate-500">({cat.count})</span>
                        </span>
                        <span className="font-semibold tabular-nums text-slate-100">
                          {formatINR(cat.amount)}{' '}
                          <span className="text-slate-400">
                            ({cat.percent.toFixed(1)}%)
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#1a2230]">
                        <div
                          className="print-bar-fill h-full rounded-full"
                          style={{
                            width: `${Math.min(100, cat.percent)}%`,
                            backgroundColor: meta.chartColor,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}

        {/* Top Expenses */}
        {sections.topExpenses && report.topExpenses.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-100">
              Top {report.topExpenses.length} Expenses
            </h4>
            <ul className="divide-y divide-[#1e2634] rounded-lg border border-[#1e2634] bg-[#0d1118]">
              {report.topExpenses.map((tx, idx) => (
                <li
                  key={tx.id}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <span className="truncate text-slate-200">
                    <span className="mr-2 font-mono text-slate-500">
                      {idx + 1}.
                    </span>
                    {tx.description}
                    <span className="ml-2 text-slate-500">{tx.date}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-100">
                    {formatINR(tx.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Daily Spend Timeline */}
        {sections.dailyTimeline && report.dailyTimeline.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-100">
              Daily Spend Timeline
            </h4>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {report.dailyTimeline.map((day) => (
                <div
                  key={day.date}
                  className="flex items-center justify-between rounded-lg border border-[#1e2634] bg-[#0d1118] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="font-medium text-slate-200">
                      {formatDisplayDate(day.date)}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {day.count} row{day.count === 1 ? '' : 's'}
                    </p>
                  </div>
                  <span className="font-semibold tabular-nums text-emerald-400">
                    {formatINR(day.debitTotal)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reusable Print-Friendly Category Pie Chart */}
        {sections.categoryBreakdown && !dateInvalid && (
          <CategoryPieChart
            transactions={rangeTransactions}
            customCategories={customCategories}
            periodLabel={`${formatDisplayDate(startDate)} — ${formatDisplayDate(endDate)}`}
            excludeUdhaarAndTransfers={excludeUdhaarAndTransfers}
            onClarifyMisc={() => onOpenClarifyRange(rangeTransactions)}
            printMode
          />
        )}

        {/* Full Transaction Ledger */}
        {sections.fullLedger && (
          <div className="space-y-2">
            <h4 className="text-sm font-semibold text-slate-100">
              Full Transaction Ledger ({report.rows.length})
            </h4>
            <div className="overflow-x-auto rounded-lg border border-[#1e2634]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#1e2634] bg-[#0d1118] text-[10px] uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2">Date</th>
                    <th className="px-3 py-2">Ref / UTR</th>
                    <th className="px-3 py-2">Remarks</th>
                    <th className="px-3 py-2">Category</th>
                    <th className="px-3 py-2">Type</th>
                    <th className="px-3 py-2 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1e2634]">
                  {report.rows.map((tx) => (
                    <tr key={tx.id}>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-300">
                        {tx.date}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-[10px] text-slate-400">
                        {tx.refId || '—'}
                      </td>
                      <td className="max-w-[260px] truncate px-3 py-2 text-slate-100">
                        {tx.description}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-slate-300">
                        {tx.category}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 capitalize text-slate-400">
                        {tx.type}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-slate-100">
                        {formatINR(tx.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Footer clarification note */}
        {report.pendingMiscCount > 0 ? (
          <p className="border-t border-[#1e2634] pt-3 text-[11px] text-amber-300/90">
            Note: {report.pendingMiscCount} unclarified Miscellaneous transaction
            {report.pendingMiscCount === 1 ? '' : 's'} ({formatINR(report.pendingMiscTotal)}) remain in this range.
          </p>
        ) : (
          report.rows.length > 0 && (
            <p className="border-t border-[#1e2634] pt-3 text-[11px] text-emerald-400">
              All transactions in this report are clarified.
            </p>
          )
        )}
      </div>
    </div>
  )
}
