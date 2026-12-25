import { useState } from 'react'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Pencil,
  Plus,
  Trash2,
  Wallet,
  X,
  Check,
} from 'lucide-react'
import {
  formatDisplayMonth,
  formatINR,
  getCategoryMeta,
} from '../../data/moneyConstants'
import type { BudgetStatusItem, ExpenseCategory } from '../../types/money'

interface MonthlyBudgetsCardProps {
  month: string
  budgetItems: BudgetStatusItem[]
  availableCategories: ExpenseCategory[]
  customCategories: string[]
  onSaveBudget: (category: ExpenseCategory, limit: number | null) => void
  onFilterCategory: (category: ExpenseCategory) => void
}

export function MonthlyBudgetsCard({
  month,
  budgetItems,
  availableCategories,
  customCategories,
  onSaveBudget,
  onFilterCategory,
}: MonthlyBudgetsCardProps) {
  const [expanded, setExpanded] = useState(true)
  const [editingCategory, setEditingCategory] = useState<string | null>(null)
  const [draftLimit, setDraftLimit] = useState('')
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCategory, setNewCategory] = useState<string>(
    () =>
      availableCategories.find(
        (cat) => !budgetItems.some((b) => b.category === cat),
      ) ?? availableCategories[0] ?? 'Miscellaneous',
  )
  const [newLimit, setNewLimit] = useState('')

  const alertCount = budgetItems.filter((b) => b.level !== 'on-track').length
  const categoriesWithoutBudget = availableCategories.filter(
    (cat) => !budgetItems.some((b) => b.category === cat),
  )

  const handleSaveEdit = (category: string) => {
    const val = Number(draftLimit)
    if (!Number.isFinite(val) || val <= 0) {
      onSaveBudget(category, null)
    } else {
      onSaveBudget(category, Math.round(val))
    }
    setEditingCategory(null)
    setDraftLimit('')
  }

  const handleAddBudget = (e: React.FormEvent) => {
    e.preventDefault()
    const val = Number(newLimit)
    const target = categoriesWithoutBudget.includes(newCategory)
      ? newCategory
      : categoriesWithoutBudget[0] ?? newCategory
    if (!target || !Number.isFinite(val) || val <= 0) return
    onSaveBudget(target, Math.round(val))
    setNewLimit('')
    setShowAddForm(false)
  }

  return (
    <section
      aria-label="Monthly Category Budgets"
      className="rounded-2xl border border-slate-700/80 bg-slate-900/90 shadow-xl shadow-black/25"
    >
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex flex-wrap items-center gap-2.5 text-left focus:outline-none"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
            <Wallet className="h-4 w-4" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-bold text-white sm:text-base">
                Monthly Category Budgets
              </h2>
              <span className="text-xs font-medium text-slate-300">
                {formatDisplayMonth(month)}
              </span>
              {alertCount > 0 && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/50 bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
                  <AlertTriangle className="h-3 w-3" />
                  {alertCount} Alert{alertCount === 1 ? '' : 's'}
                </span>
              )}
            </div>
          </div>
          {expanded ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {expanded && categoriesWithoutBudget.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setNewCategory(categoriesWithoutBudget[0])
              setShowAddForm((prev) => !prev)
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-950 px-3 py-1.5 text-xs font-bold text-slate-100 hover:border-emerald-400/60 hover:text-emerald-200"
          >
            {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showAddForm ? 'Cancel' : 'Add Budget'}
          </button>
        )}
      </div>

      {expanded && (
        <div className="space-y-4 border-t border-slate-800 px-5 pb-5 pt-4">
          {showAddForm && (
            <form
              onSubmit={handleAddBudget}
              className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 p-3"
            >
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                aria-label="Choose category for budget"
                className="flex-1 min-w-[160px] rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white focus:border-emerald-400 focus:outline-none"
              >
                {categoriesWithoutBudget.map((cat) => (
                  <option key={cat} value={cat} className="bg-slate-900">
                    {cat}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                step="1"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
                placeholder="Monthly limit (₹)"
                aria-label="Monthly limit in INR"
                className="w-36 rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white placeholder:text-slate-400 focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300"
              >
                Save Cap
              </button>
            </form>
          )}

          {budgetItems.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-700 bg-slate-950/60 px-4 py-5 text-center text-xs font-medium text-slate-300">
              No monthly budget limits set yet. Click &ldquo;Add Budget&rdquo; or ask the AI Category Assistant to set one.
            </p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {budgetItems.map((item) => {
                const isEditing = editingCategory === item.category
                const meta = getCategoryMeta(item.category, customCategories)
                const barWidth = Math.min(100, Math.round(item.percent))

                const barColor =
                  item.level === 'exceeded'
                    ? 'bg-red-500'
                    : item.level === 'approaching'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'

                const statusBadge =
                  item.level === 'exceeded'
                    ? 'border-red-400/50 bg-red-500/20 text-red-200'
                    : item.level === 'approaching'
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'

                const statusLabel =
                  item.level === 'exceeded'
                    ? 'Over Budget'
                    : item.level === 'approaching'
                      ? 'Approaching'
                      : 'On Track'

                return (
                  <article
                    key={item.category}
                    className={`space-y-2.5 rounded-xl border p-3.5 transition-colors ${
                      item.level === 'exceeded'
                        ? 'border-red-500/45 bg-red-950/20'
                        : item.level === 'approaching'
                          ? 'border-amber-400/45 bg-amber-950/15'
                          : 'border-slate-700/80 bg-slate-950/85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onFilterCategory(item.category)}
                        className="flex items-center gap-2 text-left hover:underline"
                        title={`Filter transactions to ${item.category}`}
                      >
                        <span
                          className={`h-2.5 w-2.5 shrink-0 rounded-full ${meta.dotClass}`}
                        />
                        <span className="text-sm font-bold text-white">
                          {item.category}
                        </span>
                      </button>

                      <div className="flex items-center gap-1.5">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusBadge}`}
                        >
                          {statusLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCategory(item.category)
                            setDraftLimit(String(item.limit))
                          }}
                          aria-label={`Edit budget for ${item.category}`}
                          className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-cyan-200"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onSaveBudget(item.category, null)}
                          aria-label={`Remove budget for ${item.category}`}
                          className="rounded p-1 text-slate-300 hover:bg-red-500/20 hover:text-red-200"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          value={draftLimit}
                          onChange={(e) => setDraftLimit(e.target.value)}
                          aria-label={`New limit for ${item.category}`}
                          className="flex-1 rounded-lg border border-slate-600 bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white focus:border-cyan-400 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(item.category)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-400 px-2.5 py-1 text-xs font-bold text-slate-950"
                        >
                          <Check className="h-3 w-3" />
                          Save
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingCategory(null)}
                          className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-200"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-inset ring-slate-700">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-200 tabular-nums">
                            {formatINR(item.spent)}{' '}
                            <span className="text-slate-400">
                              / {formatINR(item.limit)} ({Math.round(item.percent)}%)
                            </span>
                          </span>
                          <span
                            className={`font-bold tabular-nums ${
                              item.remaining < 0
                                ? 'text-red-300'
                                : item.level === 'approaching'
                                  ? 'text-amber-200'
                                  : 'text-emerald-300'
                            }`}
                          >
                            {item.remaining < 0
                              ? `${formatINR(Math.abs(item.remaining))} over`
                              : `${formatINR(item.remaining)} left`}
                          </span>
                        </div>
                      </>
                    )}
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}
    </section>
  )
}
