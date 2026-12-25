import { useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import { formatDisplayDate, formatINR } from '../../data/moneyConstants'
import type { Transaction } from '../../types/money'
import { isPendingMiscTransaction } from '../../utils/miscClarifier'
import {
  deduplicateTransactions,
  findSuspiciousOutliers,
  fromPaise,
  toPaise,
} from '../../utils/moneyCalculations'

interface DataHygieneModalProps {
  open: boolean
  transactions: Transaction[]
  onClose: () => void
  onRemoveDuplicates: () => void
  onDeleteTransaction: (id: string) => void
  onWipeForReimport: () => void
  onClarifyMisc?: () => void
}

export function DataHygieneModal({
  open,
  transactions,
  onClose,
  onRemoveDuplicates,
  onDeleteTransaction,
  onWipeForReimport,
  onClarifyMisc,
}: DataHygieneModalProps) {
  const [confirmWipe, setConfirmWipe] = useState(false)

  if (!open) return null

  const { duplicates } = deduplicateTransactions(transactions)
  const outliers = findSuspiciousOutliers(transactions)
  const pendingMisc = transactions.filter((t) => isPendingMiscTransaction(t, false))
  const pendingMiscTotal = fromPaise(
    pendingMisc.reduce((s, t) => s + toPaise(t.amount), 0),
  )

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Data Hygiene and Fix Duplicates"
      onClick={onClose}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[86dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-slate-100">
              Data Hygiene &amp; Fix Duplicates
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-xs">
          {/* 0. Clarify Pending Miscellaneous Shortcut */}
          {onClarifyMisc && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-amber-100">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  Unclarified Miscellaneous ({pendingMisc.length})
                </h3>
                <p className="text-amber-200/80">
                  {pendingMisc.length > 0
                    ? `${formatINR(pendingMiscTotal)} awaits 1-by-1 review for cleaner reports and pie charts.`
                    : 'All Miscellaneous transactions are clarified.'}
                </p>
              </div>
              {pendingMisc.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onClose()
                    onClarifyMisc()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Clarify Misc ({pendingMisc.length})
                </button>
              )}
            </section>
          )}

          {/* 1. Duplicate Rows Check */}
          <section className="space-y-3 rounded-lg border border-[#1e2634] bg-[#0d1118] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  Exact Duplicate Rows ({duplicates.length})
                </h3>
                <p className="text-slate-400">
                  Matched by Date + 12-digit UTR/Ref (or normalized description) + exact ₹ amount + type.
                </p>
              </div>
              {duplicates.length > 0 && (
                <button
                  type="button"
                  onClick={onRemoveDuplicates}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove All Duplicates
                </button>
              )}
            </div>

            {duplicates.length === 0 && (
              <p className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Zero duplicate rows found across {transactions.length} records.
              </p>
            )}
          </section>

          {/* 2. Suspicious Outlier Rows */}
          <section className="space-y-3 rounded-lg border border-[#1e2634] bg-[#0d1118] p-4">
            <div>
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Suspicious Outliers ({outliers.length})
              </h3>
              <p className="text-slate-400">
                Flags rows &gt; ₹25,000, bank balance/sweep codes, or credit-like narrations saved as expenses.
              </p>
            </div>

            {outliers.length === 0 ? (
              <p className="inline-flex items-center gap-1.5 text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                No suspicious outliers detected.
              </p>
            ) : (
              <ul className="space-y-2">
                {outliers.map(({ transaction, reasons }) => (
                  <li
                    key={transaction.id}
                    className="flex flex-col gap-2 rounded-lg border border-amber-500/30 bg-[#11161f] p-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="truncate font-semibold text-slate-100">
                        {transaction.description}
                      </p>
                      <p className="text-[11px] text-slate-400">
                        {formatDisplayDate(transaction.date)} · {transaction.category}
                      </p>
                      <p className="text-[11px] text-amber-300">
                        {reasons.join(' • ')}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-sm font-bold tabular-nums text-amber-200">
                        {formatINR(transaction.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransaction(transaction.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-red-500/40 bg-red-500/15 px-2.5 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/25"
                      >
                        <Trash2 className="h-3 w-3" />
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 3. Guarded Reset & Re-Import */}
          <section className="space-y-3 rounded-lg border border-red-500/30 bg-red-950/15 p-4">
            <div>
              <h3 className="text-sm font-semibold text-red-200">
                Reset &amp; Re-Import Transactions
              </h3>
              <p className="text-slate-300">
                Clears all current transactions (keeps your Merchant Rules, Custom Categories, and Budgets) so you can re-import your CSV cleanly with the hardened parser.
              </p>
            </div>

            {!confirmWipe ? (
              <button
                type="button"
                onClick={() => setConfirmWipe(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 bg-red-500/15 px-3 py-1.5 text-xs font-semibold text-red-200 hover:bg-red-500/25"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset &amp; Re-Import...
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-red-200">
                  Delete all {transactions.length} transactions?
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onWipeForReimport()
                    setConfirmWipe(false)
                    onClose()
                  }}
                  className="rounded-lg bg-red-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-400"
                >
                  Confirm Wipe
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmWipe(false)}
                  className="rounded-lg border border-[#263042] bg-[#11161f] px-3 py-1.5 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
