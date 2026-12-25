import { useMemo, useState } from 'react'
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import {
  ChevronDown,
  ChevronRight,
  FilterX,
  PieChart as PieChartIcon,
  Sparkles,
} from 'lucide-react'
import { formatINR, getCategoryMeta } from '../../data/moneyConstants'
import type { CategoryFilter, Transaction } from '../../types/money'
import {
  computeSpendingBreakdown,
  fromPaise,
} from '../../utils/moneyCalculations'

type ChartShape = 'pie' | 'donut'
type ChartMode = 'categories' | 'cashflow'

interface CategoryPieChartProps {
  transactions: Transaction[]
  customCategories?: string[]
  periodLabel: string
  excludeUdhaarAndTransfers: boolean
  activeCategoryFilter?: CategoryFilter
  onSelectCategory?: (category: CategoryFilter) => void
  onClarifyMisc?: () => void
  /** Clean light-theme mode for A4 report previews & printing */
  printMode?: boolean
  compact?: boolean
}

interface ChartSliceItem {
  name: string
  value: number
  paise: number
  percent: number
  count: number
  color: string
  isGroupedOther?: boolean
}

const CASH_FLOW_COLORS: Record<string, string> = {
  'Personal Spend': '#10b981', // emerald-500
  'Udhaar Given': '#22c55e', // green-500 (Lent)
  Transfers: '#64748b', // slate-500
  'Credits / Borrow': '#0ea5e9', // sky-500
}

interface TooltipPayloadItem {
  payload: ChartSliceItem
}

function CustomSliceTooltip({
  active,
  payload,
  printMode,
}: {
  active?: boolean
  payload?: TooltipPayloadItem[]
  printMode?: boolean
}) {
  if (!active || !payload || payload.length === 0) return null
  const slice = payload[0].payload
  return (
    <div
      className={`rounded-xl border px-3 py-2 shadow-xl ${
        printMode
          ? 'border-slate-300 bg-white text-slate-900'
          : 'border-[#263042] bg-[#0d1118]/95 text-slate-100'
      }`}
    >
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        <span className="text-xs font-semibold">{slice.name}</span>
      </div>
      <p className="mt-1 text-sm font-bold tabular-nums">
        {formatINR(slice.value)}
      </p>
      <p
        className={`text-[11px] tabular-nums ${
          printMode ? 'text-slate-600' : 'text-slate-400'
        }`}
      >
        {slice.percent.toFixed(1)}% share · {slice.count}{' '}
        {slice.count === 1 ? 'entry' : 'entries'}
      </p>
    </div>
  )
}

export function CategoryPieChart({
  transactions,
  customCategories = [],
  periodLabel,
  excludeUdhaarAndTransfers,
  activeCategoryFilter = 'All',
  onSelectCategory,
  onClarifyMisc,
  printMode = false,
  compact = false,
}: CategoryPieChartProps) {
  const [shape, setShape] = useState<ChartShape>('pie')
  const [mode, setMode] = useState<ChartMode>('categories')
  const [showTinyExpanded, setShowTinyExpanded] = useState(false)

  const breakdown = useMemo(
    () => computeSpendingBreakdown(transactions, excludeUdhaarAndTransfers),
    [transactions, excludeUdhaarAndTransfers],
  )

  const fullCategorySlices = useMemo<ChartSliceItem[]>(
    () =>
      breakdown.categories.map((c) => ({
        name: c.name,
        value: c.amount,
        paise: c.paise,
        percent: c.percent,
        count: c.count,
        color: getCategoryMeta(c.name, customCategories).chartColor,
      })),
    [breakdown.categories, customCategories],
  )

  const cashFlowSlices = useMemo<ChartSliceItem[]>(
    () =>
      breakdown.cashFlowSlices.map((c) => ({
        name: c.name,
        value: c.amount,
        paise: c.paise,
        percent: c.percent,
        count: c.count,
        color: CASH_FLOW_COLORS[c.name] ?? '#10b981',
      })),
    [breakdown.cashFlowSlices],
  )

  // Visually group tiny slices (<3%) into "Other" in the pie so labels never crowd; keep expandable in legend
  const { visualSlices, tinySlices } = useMemo(() => {
    const source = mode === 'categories' ? fullCategorySlices : cashFlowSlices
    if (mode === 'cashflow' || source.length <= 5) {
      return { visualSlices: source, tinySlices: [] as ChartSliceItem[] }
    }
    const big: ChartSliceItem[] = []
    const tiny: ChartSliceItem[] = []
    for (const slice of source) {
      if (slice.percent < 3 && slice.name !== 'Miscellaneous') {
        tiny.push(slice)
      } else {
        big.push(slice)
      }
    }
    if (tiny.length <= 1) {
      return { visualSlices: source, tinySlices: [] as ChartSliceItem[] }
    }
    const tinyPaise = tiny.reduce((s, x) => s + x.paise, 0)
    const tinyCount = tiny.reduce((s, x) => s + x.count, 0)
    const tinyPercent =
      breakdown.personalSpendPaise > 0
        ? (tinyPaise / breakdown.personalSpendPaise) * 100
        : 0
    return {
      visualSlices: [
        ...big,
        {
          name: `Other (${tiny.length})`,
          value: fromPaise(tinyPaise),
          paise: tinyPaise,
          percent: tinyPercent,
          count: tinyCount,
          color: '#475569',
          isGroupedOther: true,
        },
      ],
      tinySlices: tiny,
    }
  }, [mode, fullCategorySlices, cashFlowSlices, breakdown.personalSpendPaise])

  const centerTotal =
    mode === 'categories' ? breakdown.personalSpend : breakdown.totalCashFlow
  const centerLabel = mode === 'categories' ? 'Personal Spend' : 'Cash Flow'

  const handleSliceClick = (slice: ChartSliceItem) => {
    if (slice.isGroupedOther) {
      setShowTinyExpanded((prev) => !prev)
      return
    }
    if (!onSelectCategory || mode !== 'categories') return
    onSelectCategory(activeCategoryFilter === slice.name ? 'All' : slice.name)
  }

  const cardSurface = printMode
    ? 'border-slate-200 bg-white text-slate-900'
    : 'border-[#1e2634] bg-[#11161f] text-slate-100'
  const mutedText = printMode ? 'text-slate-600' : 'text-slate-400'
  const pillActive = printMode
    ? 'bg-emerald-600 text-white'
    : 'bg-emerald-500/20 text-emerald-300 ring-1 ring-inset ring-emerald-500/35'
  const pillIdle = printMode
    ? 'text-slate-600 hover:bg-slate-100'
    : 'text-slate-400 hover:text-slate-200'

  const legendRows =
    mode === 'categories'
      ? showTinyExpanded || tinySlices.length === 0
        ? fullCategorySlices
        : visualSlices.filter((s) => !s.isGroupedOther)
      : cashFlowSlices

  return (
    <section
      aria-label="Spending Breakdown chart"
      className={`rounded-xl border p-4 sm:p-5 ${cardSurface}`}
    >
      {/* Header & Toggles */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <PieChartIcon className="h-4 w-4 text-emerald-400" />
            Spending Breakdown
          </h3>
          <p className={`text-[11px] ${mutedText}`}>
            {periodLabel}
            {mode === 'categories' && excludeUdhaarAndTransfers
              ? ' · Udhaar & transfers excluded'
              : ''}
          </p>
        </div>

        <div className="no-print flex flex-wrap items-center gap-1.5">
          <div
            className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
              printMode
                ? 'border-slate-200 bg-slate-50'
                : 'border-[#263042] bg-[#0d1118]'
            }`}
          >
            <button
              type="button"
              onClick={() => setMode('categories')}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                mode === 'categories' ? pillActive : pillIdle
              }`}
            >
              Categories
            </button>
            <button
              type="button"
              onClick={() => setMode('cashflow')}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                mode === 'cashflow' ? pillActive : pillIdle
              }`}
            >
              Cash Flow
            </button>
          </div>

          <div
            className={`inline-flex rounded-lg border p-0.5 text-[11px] ${
              printMode
                ? 'border-slate-200 bg-slate-50'
                : 'border-[#263042] bg-[#0d1118]'
            }`}
          >
            <button
              type="button"
              onClick={() => setShape('pie')}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                shape === 'pie' ? pillActive : pillIdle
              }`}
            >
              Pie
            </button>
            <button
              type="button"
              onClick={() => setShape('donut')}
              className={`rounded-md px-2 py-1 font-medium transition-colors ${
                shape === 'donut' ? pillActive : pillIdle
              }`}
            >
              Donut
            </button>
          </div>
        </div>
      </div>

      {/* Filtered Pill */}
      {mode === 'categories' &&
        activeCategoryFilter !== 'All' &&
        onSelectCategory && (
          <div className="no-print mb-3">
            <button
              type="button"
              onClick={() => onSelectCategory('All')}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/25"
            >
              Filtered: {activeCategoryFilter}
              <FilterX className="h-3 w-3" />
            </button>
          </div>
        )}

      {/* Body */}
      {visualSlices.length === 0 ? (
        <div
          className={`flex h-48 flex-col items-center justify-center rounded-xl border border-dashed px-4 text-center ${
            printMode
              ? 'border-slate-300 bg-slate-50'
              : 'border-[#263042] bg-[#0d1118]'
          }`}
        >
          <PieChartIcon className={`h-7 w-7 ${mutedText}`} />
          <p className="mt-2 text-xs font-medium">₹0 spent in {periodLabel}</p>
          <p className={`mt-0.5 text-[11px] ${mutedText}`}>
            Add or import transactions, or switch months above.
          </p>
        </div>
      ) : (
        <div
          className={`grid items-center gap-4 ${
            compact ? 'sm:grid-cols-12' : 'md:grid-cols-12'
          }`}
        >
          {/* Chart */}
          <div
            className={`relative w-full ${
              compact ? 'h-52 sm:col-span-5' : 'h-60 md:col-span-5'
            }`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={visualSlices}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={shape === 'donut' ? 54 : 0}
                  outerRadius={compact ? 82 : 92}
                  paddingAngle={visualSlices.length > 1 ? 2 : 0}
                  stroke={printMode ? '#ffffff' : '#11161f'}
                  strokeWidth={2}
                  isAnimationActive={!printMode}
                  animationDuration={450}
                  onClick={(_entry, index) => {
                    const slice = visualSlices[index]
                    if (slice) handleSliceClick(slice)
                  }}
                  className={onSelectCategory ? 'cursor-pointer' : ''}
                >
                  {visualSlices.map((slice) => {
                    const isDimmed =
                      mode === 'categories' &&
                      activeCategoryFilter !== 'All' &&
                      activeCategoryFilter !== slice.name &&
                      !slice.isGroupedOther
                    return (
                      <Cell
                        key={slice.name}
                        fill={slice.color}
                        fillOpacity={isDimmed ? 0.25 : 0.96}
                        className="transition-opacity duration-200 focus:outline-none"
                      />
                    )
                  })}
                </Pie>
                <Tooltip content={<CustomSliceTooltip printMode={printMode} />} />
              </PieChart>
            </ResponsiveContainer>

            {shape === 'donut' && (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className={`text-[10px] font-medium uppercase tracking-wide ${mutedText}`}>
                  {centerLabel}
                </span>
                <span className="text-sm font-bold tabular-nums">
                  {formatINR(centerTotal)}
                </span>
              </div>
            )}
          </div>

          {/* Interactive Legend */}
          <div
            className={`space-y-1.5 ${
              compact ? 'sm:col-span-7' : 'md:col-span-7'
            }`}
          >
            {legendRows.map((slice) => {
              const isSelected =
                mode === 'categories' && activeCategoryFilter === slice.name
              const isMiscRow =
                mode === 'categories' && slice.name === 'Miscellaneous'
              return (
                <div key={slice.name} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSliceClick(slice)}
                    className={`flex min-w-0 flex-1 items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-emerald-500/45 bg-emerald-500/15'
                        : printMode
                          ? 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                          : 'border-[#1e2634] bg-[#0d1118] hover:border-[#303d52]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate font-medium">{slice.name}</span>
                    </span>
                    <span className="ml-2 flex shrink-0 items-center gap-2 tabular-nums">
                      <span className="font-semibold">{formatINR(slice.value)}</span>
                      <span className={`w-10 text-right text-[11px] ${mutedText}`}>
                        {slice.percent.toFixed(1)}%
                      </span>
                    </span>
                  </button>

                  {isMiscRow &&
                    breakdown.pendingMiscCount > 0 &&
                    onClarifyMisc &&
                    !printMode && (
                      <button
                        type="button"
                        onClick={onClarifyMisc}
                        title={`Clarify ${breakdown.pendingMiscCount} Miscellaneous transactions`}
                        className="no-print shrink-0 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2 py-1.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25"
                      >
                        Clarify {breakdown.pendingMiscCount}
                      </button>
                    )}
                </div>
              )
            })}

            {mode === 'categories' && tinySlices.length > 1 && (
              <button
                type="button"
                onClick={() => setShowTinyExpanded((prev) => !prev)}
                className={`inline-flex items-center gap-1 pt-0.5 text-[11px] font-medium ${mutedText} hover:text-emerald-400`}
              >
                {showTinyExpanded ? (
                  <ChevronDown className="h-3 w-3" />
                ) : (
                  <ChevronRight className="h-3 w-3" />
                )}
                {showTinyExpanded
                  ? 'Group slices under 3%'
                  : `Show ${tinySlices.length} small categories (< 3%)`}
              </button>
            )}

            {/* Subtle Clarify CTA Footer */}
            {mode === 'categories' &&
              breakdown.pendingMiscCount > 0 &&
              onClarifyMisc &&
              !printMode && (
                <div className="no-print pt-2">
                  <button
                    type="button"
                    onClick={onClarifyMisc}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Clarify {breakdown.pendingMiscCount} Misc (
                    {formatINR(breakdown.pendingMiscTotal)})
                  </button>
                </div>
              )}
          </div>
        </div>
      )}
    </section>
  )
}
