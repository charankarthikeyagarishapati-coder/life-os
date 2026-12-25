import { useState } from 'react'
import {
  ArrowUpDown,
  Check,
  Filter,
  FilterX,
  Pencil,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  formatDisplayDate,
  formatDisplayTime,
  formatINR,
  getCategoryMeta,
} from '../../data/moneyConstants'
import type {
  CategoryFilter,
  ExpenseCategory,
  SortOption,
  Transaction,
} from '../../types/money'

interface TransactionsTableProps {
  transactions: Transaction[]
  availableCategories?: ExpenseCategory[]
  customCategories?: string[]
  activeCategoryFilter: CategoryFilter
  sortOption: SortOption
  hygieneIssueCount?: number
  onOpenDataHygiene?: () => void
  onCategoryFilterChange: (filter: CategoryFilter) => void
  onSortChange: (sort: SortOption) => void
  onUpdateNote: (id: string, note: string) => void
  onEditTransaction: (tx: Transaction) => void
  onDeleteTransaction: (id: string) => void
}

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'highest', label: 'Highest Amount' },
  { value: 'lowest', label: 'Lowest Amount' },
]

export function TransactionsTable({
  transactions,
  availableCategories = DEFAULT_EXPENSE_CATEGORIES,
  customCategories = [],
  activeCategoryFilter,
  sortOption,
  hygieneIssueCount = 0,
  onOpenDataHygiene,
  onCategoryFilterChange,
  onSortChange,
  onUpdateNote,
  onEditTransaction,
  onDeleteTransaction,
}: TransactionsTableProps) {
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null)
  const [expandedDescId, setExpandedDescId] = useState<string | null>(null)

  const filterOptions: Array<{ value: CategoryFilter; label: string }> = [
    { value: 'All', label: 'All Categories' },
    ...availableCategories.map((cat) => ({
      value: cat as CategoryFilter,
      label: cat,
    })),
    { value: 'Borrowed', label: 'Borrowed (I Owe)' },
    { value: 'Lent', label: 'Lent (Owed to Me)' },
  ]

  const handleNoteChange = (id: string, value: string) => {
    onUpdateNote(id, value)
    setSavedNoteId(id)
    window.setTimeout(() => {
      setSavedNoteId((current) => (current === id ? null : current))
    }, 1200)
  }

  return (
    <section
      aria-label="Transactions table"
      className="overflow-hidden rounded-xl border border-[#1e2634] bg-[#11161f]"
    >
      {/* Toolbar */}
      <div className="space-y-3 border-b border-[#1e2634] p-4 sm:p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-100">
              Transactions
            </h2>
            <span className="rounded-full border border-[#263042] bg-[#0d1118] px-2.5 py-0.5 text-xs font-medium text-slate-300 tabular-nums">
              {transactions.length} shown
            </span>
            {activeCategoryFilter !== 'All' && (
              <button
                type="button"
                onClick={() => onCategoryFilterChange('All')}
                className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300 hover:bg-emerald-500/20"
              >
                <FilterX className="h-3 w-3" />
                Clear Filter
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenDataHygiene && (
              <button
                type="button"
                onClick={onOpenDataHygiene}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-emerald-500/40"
              >
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                Data Hygiene
                {hygieneIssueCount > 0 && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0 text-[10px] font-bold text-amber-300">
                    {hygieneIssueCount}
                  </span>
                )}
              </button>
            )}

            {/* Quick Sort: Highest Amount pill */}
            <button
              type="button"
              onClick={() =>
                onSortChange(sortOption === 'highest' ? 'newest' : 'highest')
              }
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                sortOption === 'highest'
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#263042] bg-[#0d1118] text-slate-300 hover:text-white'
              }`}
            >
              Highest ₹
            </button>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-400">
              <Filter className="h-3.5 w-3.5 text-slate-400" />
              <select
                value={activeCategoryFilter}
                onChange={(e) =>
                  onCategoryFilterChange(e.target.value as CategoryFilter)
                }
                aria-label="Filter by category"
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
              >
                {filterOptions.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#11161f] text-slate-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1.5 text-xs text-slate-400">
              <ArrowUpDown className="h-3.5 w-3.5 text-emerald-400" />
              <select
                value={sortOption}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                aria-label="Sort transactions"
                className="bg-transparent text-xs font-medium text-slate-200 focus:outline-none"
              >
                {SORT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value}
                    value={opt.value}
                    className="bg-[#11161f] text-slate-100"
                  >
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Responsive Table with Pinned Right ₹ Amount Column */}
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#1e2634] bg-[#0d1118] text-[11px] font-medium uppercase tracking-wider text-slate-400">
            <tr>
              <th className="px-4 py-3 whitespace-nowrap">Date</th>
              <th className="px-4 py-3">Shop / Description</th>
              <th className="px-4 py-3 whitespace-nowrap">Category</th>
              <th className="hidden lg:table-cell px-4 py-3 w-[210px]">Notes</th>
              <th className="sticky right-[68px] bg-[#0d1118] px-4 py-3 text-right whitespace-nowrap">
                Amount (₹)
              </th>
              <th className="sticky right-0 w-[68px] bg-[#0d1118] px-3 py-3 text-right whitespace-nowrap">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1e2634]">
            {transactions.length === 0 ? (
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-400"
                >
                  No transactions match this period and filter.
                </td>
              </tr>
            ) : (
              transactions.map((tx) => {
                const isBorrowed = tx.type === 'borrowed'
                const isLent = tx.type === 'lent'
                const isCredit = tx.type === 'credit'
                const isExpanded = expandedDescId === tx.id

                const badgeClass = isBorrowed
                  ? 'border-red-500/35 bg-red-500/15 text-red-300'
                  : isLent
                    ? 'border-green-500/35 bg-green-500/15 text-green-300'
                    : isCredit
                      ? 'border-sky-500/35 bg-sky-500/15 text-sky-300'
                      : tx.category !== 'Udhaar'
                        ? getCategoryMeta(tx.category, customCategories).badgeClass
                        : 'border-slate-700 bg-slate-800 text-slate-300'

                const categoryLabel = isBorrowed
                  ? 'Borrowed'
                  : isLent
                    ? 'Lent'
                    : isCredit
                      ? 'Credit'
                      : tx.category

                const amountClass = isBorrowed
                  ? 'text-red-400'
                  : isLent || isCredit
                    ? 'text-green-400'
                    : 'text-slate-100'

                const amountPrefix = isBorrowed
                  ? '−'
                  : isLent || isCredit
                    ? '+'
                    : ''

                return (
                  <tr
                    key={tx.id}
                    className="group transition-colors hover:bg-[#151c27]"
                  >
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="text-xs font-medium text-slate-200">
                        {formatDisplayDate(tx.date)}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {formatDisplayTime(tx.time)}
                      </p>
                    </td>

                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedDescId(isExpanded ? null : tx.id)
                        }
                        title={tx.description}
                        className="block max-w-[260px] text-left focus:outline-none"
                      >
                        <span
                          className={`block text-xs font-medium text-slate-100 sm:text-sm ${
                            isExpanded ? 'whitespace-normal break-words' : 'truncate'
                          }`}
                        >
                          {tx.description}
                        </span>
                        {tx.refId && (
                          <span className="block text-[10px] text-slate-500 tabular-nums">
                            Ref: {tx.refId}
                          </span>
                        )}
                      </button>
                    </td>

                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                      >
                        {categoryLabel}
                      </span>
                    </td>

                    <td className="hidden lg:table-cell px-4 py-3">
                      <div className="relative flex items-center">
                        <input
                          type="text"
                          value={tx.notes}
                          onChange={(e) => handleNoteChange(tx.id, e.target.value)}
                          placeholder="Add note..."
                          aria-label={`Notes for ${tx.description}`}
                          className="w-full rounded-md border border-transparent bg-[#0d1118] px-2 py-1 pr-6 text-xs text-slate-200 placeholder:text-slate-600 hover:border-[#263042] focus:border-emerald-500/50 focus:outline-none"
                        />
                        {savedNoteId === tx.id && (
                          <Check
                            aria-label="Note saved"
                            className="pointer-events-none absolute right-1.5 h-3.5 w-3.5 text-emerald-400"
                          />
                        )}
                      </div>
                    </td>

                    <td
                      className={`sticky right-[68px] whitespace-nowrap bg-[#11161f] px-4 py-3 text-right text-sm font-semibold tabular-nums group-hover:bg-[#151c27] ${amountClass}`}
                    >
                      {amountPrefix}
                      {formatINR(tx.amount)}
                    </td>

                    <td className="sticky right-0 whitespace-nowrap bg-[#11161f] px-3 py-3 text-right group-hover:bg-[#151c27]">
                      <div className="inline-flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => onEditTransaction(tx)}
                          aria-label={`Edit ${tx.description}`}
                          className="rounded p-1.5 text-slate-400 hover:bg-[#1a2230] hover:text-emerald-300"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTransaction(tx.id)}
                          aria-label={`Delete ${tx.description}`}
                          className="rounded p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  )
}
