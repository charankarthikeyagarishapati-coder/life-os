import { useState } from 'react'
import { BookmarkCheck, Sparkles, X, ArrowRight } from 'lucide-react'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  getCategoryMeta,
} from '../../data/moneyConstants'
import type {
  ExpenseCategory,
  MerchantRules,
  RuleSuggestion,
} from '../../types/money'

interface MerchantRulesBarProps {
  rules: MerchantRules
  availableCategories?: ExpenseCategory[]
  customCategories?: string[]
  suggestion: RuleSuggestion | null
  onSaveRule: (merchantKey: string, category: ExpenseCategory) => void
  onDeleteRule: (merchantKey: string) => void
  onDismissSuggestion: () => void
}

export function MerchantRulesBar({
  rules,
  availableCategories = DEFAULT_EXPENSE_CATEGORIES,
  customCategories = [],
  suggestion,
  onSaveRule,
  onDeleteRule,
  onDismissSuggestion,
}: MerchantRulesBarProps) {
  const [selection, setSelection] = useState<{
    merchantKey: string
    category: ExpenseCategory
  } | null>(null)

  const activeSuggestionCategory: ExpenseCategory =
    suggestion && selection?.merchantKey === suggestion.merchantKey
      ? selection.category
      : suggestion?.category ?? 'Miscellaneous'

  const ruleEntries = Object.entries(rules).sort(([a], [b]) => a.localeCompare(b))

  return (
    <div className="space-y-3">
      {/* Inline Auto-Learn Prompt Banner */}
      {suggestion && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl border border-cyan-500/30 bg-cyan-500/10 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 sm:items-center">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-cyan-500/20 text-cyan-300 sm:mt-0">
              <Sparkles className="h-4 w-4" />
            </span>
            <p className="text-xs leading-relaxed text-cyan-100 sm:text-sm">
              Always assign{' '}
              <span className="font-semibold text-white">
                {suggestion.displayName}
              </span>{' '}
              to{' '}
              <span className="font-semibold text-cyan-300">
                {activeSuggestionCategory}
              </span>
              ?
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choose rule category"
              value={activeSuggestionCategory}
              onChange={(e) => {
                if (!suggestion) return
                setSelection({
                  merchantKey: suggestion.merchantKey,
                  category: e.target.value as ExpenseCategory,
                })
              }}
              className="rounded-lg border border-cyan-500/30 bg-slate-950/90 px-2.5 py-1.5 text-xs text-slate-200 focus:border-cyan-400 focus:outline-none"
            >
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                onSaveRule(suggestion.merchantKey, activeSuggestionCategory)
                setSelection(null)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
            >
              <BookmarkCheck className="h-3.5 w-3.5" />
              Save Rule
            </button>

            <button
              type="button"
              onClick={() => {
                onDismissSuggestion()
                setSelection(null)
              }}
              aria-label="Dismiss suggestion"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-900 hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Removable Saved Rules Chip List */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-800/80 bg-slate-900/50 px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          <BookmarkCheck className="h-3.5 w-3.5 text-emerald-400" />
          Auto-Learn Rules ({ruleEntries.length}):
        </span>

        {ruleEntries.length === 0 ? (
          <span className="text-xs text-slate-500">
            No saved rules yet — add or edit an expense to learn a shop rule.
          </span>
        ) : (
          ruleEntries.map(([merchantKey, category]) => {
            const meta = getCategoryMeta(category, customCategories)
            return (
              <span
                key={merchantKey}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-950/80 pl-2.5 pr-1 py-1 text-xs text-slate-200"
              >
                <span className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`} />
                <span className="capitalize font-medium">{merchantKey}</span>
                <ArrowRight className="h-3 w-3 text-slate-600" />
                <span className="text-slate-400">{category}</span>
                <button
                  type="button"
                  onClick={() => onDeleteRule(merchantKey)}
                  aria-label={`Remove rule for ${merchantKey}`}
                  title={`Remove rule for ${merchantKey}`}
                  className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-red-500/20 hover:text-red-300"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )
          })
        )}
      </div>
    </div>
  )
}
