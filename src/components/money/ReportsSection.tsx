import { lazy } from 'react'
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { CalendarDays, CalendarRange, FilterX, PieChart as PieIcon } from 'lucide-react'
import { useVisuals } from '../../context/useVisuals'
import { SceneBoundary } from '../three/SceneBoundary'

const LazySpendingTorus3D = lazy(() => import('../three/SpendingTorus3D'))
import {
  DEFAULT_EXPENSE_CATEGORIES,
  formatDisplayDate,
  formatDisplayMonth,
  formatINR,
  getCategoryMeta,
} from '../../data/moneyConstants'
import type {
  CategoryFilter,
  ExpenseCategory,
  ReportMode,
  Transaction,
} from '../../types/money'

interface ReportsSectionProps {
  mode: ReportMode
  selectedDate: string
  selectedMonth: string
  periodTransactions: Transaction[]
  availableCategories?: ExpenseCategory[]
  customCategories?: string[]
  activeCategoryFilter: CategoryFilter
  onModeChange: (mode: ReportMode) => void
  onDateChange: (date: string) => void
  onMonthChange: (month: string) => void
  onSelectCategory: (category: CategoryFilter) => void
}

interface SliceData {
  name: ExpenseCategory
  value: number
  percent: number
  color: string
  count: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ payload: SliceData }>
}

function CategoryTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const slice = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-950/95 px-3.5 py-2.5 shadow-xl">
      <div className="flex items-center gap-2">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        <span className="text-xs font-semibold text-slate-100">{slice.name}</span>
      </div>
      <p className="mt-1 text-sm font-bold text-white">{formatINR(slice.value)}</p>
      <p className="text-[11px] text-slate-400">
        {slice.percent.toFixed(1)}% of spending • {slice.count}{' '}
        {slice.count === 1 ? 'entry' : 'entries'}
      </p>
    </div>
  )
}

export function ReportsSection({
  mode,
  selectedDate,
  selectedMonth,
  periodTransactions,
  availableCategories = DEFAULT_EXPENSE_CATEGORIES,
  customCategories = [],
  activeCategoryFilter,
  onModeChange,
  onDateChange,
  onMonthChange,
  onSelectCategory,
}: ReportsSectionProps) {
  const { use3D } = useVisuals()
  const realExpenses = periodTransactions.filter((t) => t.type === 'expense')
  const totalSpending = realExpenses.reduce((sum, t) => sum + t.amount, 0)
  const totalBorrowed = periodTransactions
    .filter((t) => t.type === 'borrowed')
    .reduce((sum, t) => sum + t.amount, 0)
  const totalLent = periodTransactions
    .filter((t) => t.type === 'lent')
    .reduce((sum, t) => sum + t.amount, 0)

  const categoryTotals = new Map<ExpenseCategory, { value: number; count: number }>()
  for (const cat of availableCategories) {
    categoryTotals.set(cat, { value: 0, count: 0 })
  }
  for (const tx of realExpenses) {
    if (tx.category !== 'Udhaar') {
      const current = categoryTotals.get(tx.category) ?? { value: 0, count: 0 }
      categoryTotals.set(tx.category, {
        value: current.value + tx.amount,
        count: current.count + 1,
      })
    }
  }

  const chartData: SliceData[] = Array.from(categoryTotals.entries())
    .map(([cat, entry]) => ({
      name: cat,
      value: entry.value,
      count: entry.count,
      percent: totalSpending > 0 ? (entry.value / totalSpending) * 100 : 0,
      color: getCategoryMeta(cat, customCategories).chartColor,
    }))
    .filter((item) => item.value > 0)
    .sort((a, b) => b.value - a.value)

  const handleSliceClick = (category: ExpenseCategory) => {
    onSelectCategory(activeCategoryFilter === category ? 'All' : category)
  }

  const periodLabel =
    mode === 'daily'
      ? formatDisplayDate(selectedDate)
      : formatDisplayMonth(selectedMonth)

  return (
    <section
      aria-label="Daily and monthly spending reports"
      className="space-y-4 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-2xl shadow-black/25 sm:p-6"
    >
      {/* Controls Bar */}
      <div className="flex flex-col gap-3 border-b border-slate-800/70 pb-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl border border-slate-800 bg-slate-950/70 p-1">
            <button
              type="button"
              onClick={() => onModeChange('daily')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                mode === 'daily'
                  ? 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              Daily Report
            </button>
            <button
              type="button"
              onClick={() => onModeChange('monthly')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                mode === 'monthly'
                  ? 'bg-cyan-500/15 text-cyan-300 ring-1 ring-inset ring-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Monthly Report
            </button>
          </div>

          {mode === 'daily' ? (
            <input
              type="date"
              aria-label="Select report date"
              value={selectedDate}
              onChange={(e) => onDateChange(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-emerald-500/50 focus:outline-none focus:ring-1 focus:ring-emerald-500/40"
            />
          ) : (
            <input
              type="month"
              aria-label="Select report month"
              value={selectedMonth}
              onChange={(e) => onMonthChange(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 focus:border-cyan-500/50 focus:outline-none focus:ring-1 focus:ring-cyan-500/40"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">
            Showing <span className="font-medium text-slate-200">{periodLabel}</span>
          </span>
          {activeCategoryFilter !== 'All' && (
            <button
              type="button"
              onClick={() => onSelectCategory('All')}
              className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-300 transition-colors hover:bg-emerald-500/25"
            >
              <FilterX className="h-3.5 w-3.5" />
              Clear Filter ({activeCategoryFilter})
            </button>
          )}
        </div>
      </div>

      {/* KPI Row + Pie Breakdown */}
      <div className="grid gap-6 lg:grid-cols-12 lg:items-center">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:col-span-5 lg:grid-cols-1">
          <div className="rounded-xl border border-slate-800/80 bg-slate-950/60 p-4 col-span-2 sm:col-span-1">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Real Spending
            </p>
            <p className="mt-1 text-2xl font-bold tracking-tight text-slate-50">
              {formatINR(totalSpending)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {realExpenses.length} expense{realExpenses.length === 1 ? '' : 's'} (Udhaar excluded)
            </p>
          </div>

          <div className="rounded-xl border border-red-500/25 bg-red-500/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-red-300/80">
              Borrowed (I Owe)
            </p>
            <p className="mt-1 text-xl font-bold tracking-tight text-red-400">
              {formatINR(totalBorrowed)}
            </p>
          </div>

          <div className="rounded-xl border border-green-500/25 bg-green-500/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-green-300/80">
              Lent (Owed to Me)
            </p>
            <p className="mt-1 text-xl font-bold tracking-tight text-green-400">
              {formatINR(totalLent)}
            </p>
          </div>
        </div>

        {/* Interactive 3D Glass Torus (falls back to Recharts 2D Pie Chart) */}
        <div className="grid gap-4 sm:grid-cols-2 sm:items-center lg:col-span-7">
          <div className="relative h-64 w-full">
            {chartData.length > 0 ? (
              (() => {
                const pie2D = (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={chartData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={92}
                        paddingAngle={3}
                        stroke="#0b0e14"
                        strokeWidth={2}
                        onClick={(_entry, index) => {
                          const slice = chartData[index]
                          if (slice) handleSliceClick(slice.name)
                        }}
                        className="cursor-pointer focus:outline-none"
                      >
                        {chartData.map((entry) => {
                          const isDimmed =
                            activeCategoryFilter !== 'All' &&
                            activeCategoryFilter !== entry.name
                          return (
                            <Cell
                              key={entry.name}
                              fill={entry.color}
                              fillOpacity={isDimmed ? 0.25 : 0.95}
                              className="transition-opacity duration-200 cursor-pointer"
                            />
                          )
                        })}
                      </Pie>
                      <Tooltip content={<CategoryTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                )

                return use3D ? (
                  <SceneBoundary fallback={pie2D}>
                    <LazySpendingTorus3D
                      data={chartData}
                      totalSpending={totalSpending}
                      activeCategoryFilter={activeCategoryFilter}
                      onSelectCategory={handleSliceClick}
                    />
                  </SceneBoundary>
                ) : (
                  pie2D
                )
              })()
            ) : (
              <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 text-center">
                <PieIcon className="h-8 w-8 text-slate-600" />
                <p className="mt-2 text-sm font-medium text-slate-300">
                  No expenses in this period
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Add a transaction or switch the date/month.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between pb-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Spending Share
              </p>
              <p className="text-[11px] text-slate-500">Click slice to filter</p>
            </div>
            {chartData.length === 0 ? (
              <p className="text-xs text-slate-500">
                Categories appear here once expenses are recorded for {periodLabel}.
              </p>
            ) : (
              chartData.map((slice) => {
                const isSelected = activeCategoryFilter === slice.name
                return (
                  <button
                    key={slice.name}
                    type="button"
                    onClick={() => handleSliceClick(slice.name)}
                    className={`flex w-full items-center justify-between rounded-xl border px-3 py-2 text-left transition-all ${
                      isSelected
                        ? 'border-emerald-500/40 bg-emerald-500/10 ring-1 ring-inset ring-emerald-500/20'
                        : 'border-slate-800/80 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: slice.color }}
                      />
                      <span className="truncate text-xs font-medium text-slate-200">
                        {slice.name}
                      </span>
                    </div>
                    <div className="ml-2 flex items-center gap-2.5 shrink-0">
                      <span className="text-xs font-semibold text-slate-100">
                        {formatINR(slice.value)}
                      </span>
                      <span className="w-11 text-right text-[11px] font-medium text-slate-400">
                        {slice.percent.toFixed(0)}%
                      </span>
                    </div>
                  </button>
                )
              })
            )}
          </div>
        </div>
      </div>
    </section>
  )
}
