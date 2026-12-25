import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  SkipForward,
  Sparkles,
  Split,
  Trash2,
  X,
} from 'lucide-react'
import { formatDisplayDate, formatINR } from '../../data/moneyConstants'
import type {
  ExpenseCategory,
  Transaction,
  TransactionKind,
} from '../../types/money'
import {
  CLARIFY_EXPENSE_SHORTCUTS,
  applyClarification,
  extractCounterpartyName,
  isPendingMiscTransaction,
  loadCounterpartyHints,
  normalizeCounterpartyKey,
  saveCounterpartyHint,
  suggestClarification,
  undoClarification,
  type ClarificationUndoEntry,
  type SplitPartInput,
} from '../../utils/miscClarifier'
import { fromPaise, toPaise } from '../../utils/moneyCalculations'

interface ClarifyMiscModalProps {
  open: boolean
  /** Transactions currently scoped to the active view / report date range */
  scopedTransactions: Transaction[]
  /** Full account transaction history (for smart hints, same-day context, open Udhaar) */
  allTransactions: Transaction[]
  customCategories: string[]
  onCommitTransactions: (nextTransactions: Transaction[]) => void
  onAddCustomCategory?: (name: string) => void
  onDoneAndViewReport: () => void
  onClose: () => void
}

const CREDIT_OPTIONS: Array<{
  kind: TransactionKind
  category: string
  label: string
  keycap?: string
}> = [
  { kind: 'borrow', category: 'Udhaar', label: 'Borrow (Udhaar Taken)', keycap: 'B' },
  { kind: 'repayment_received', category: 'Udhaar', label: 'Repayment Received' },
  { kind: 'reimbursement', category: 'Miscellaneous', label: 'Bill Split / Reimbursement' },
  { kind: 'income', category: 'Income / Refund', label: 'Allowance / Income / Refund' },
  { kind: 'expense', category: 'Miscellaneous', label: 'Keep Miscellaneous', keycap: 'M' },
]

function computeInitialPersonalSpendPaise(txs: Transaction[]): number {
  let sum = 0
  for (const tx of txs) {
    if (tx.type !== 'expense') continue
    if (
      tx.transactionKind &&
      tx.transactionKind !== 'expense'
    ) {
      continue
    }
    sum += toPaise(tx.amount)
  }
  return sum
}

export function ClarifyMiscModal({
  open,
  scopedTransactions,
  allTransactions,
  customCategories,
  onCommitTransactions,
  onAddCustomCategory,
  onDoneAndViewReport,
  onClose,
}: ClarifyMiscModalProps) {
  const [includeSkipped, setIncludeSkipped] = useState(false)
  const [sessionInitialSpendPaise] = useState(() =>
    computeInitialPersonalSpendPaise(allTransactions),
  )
  const [undoStack, setUndoStack] = useState<ClarificationUndoEntry[]>([])
  const [hints, setHints] = useState(() => loadCounterpartyHints())

  // Active form draft
  const [selectedKind, setSelectedKind] = useState<TransactionKind>('expense')
  const [selectedCategory, setSelectedCategory] = useState<ExpenseCategory>('Food')
  const [counterpartyDraft, setCounterpartyDraft] = useState('')
  const [dueDateDraft, setDueDateDraft] = useState('')
  const [noteDraft, setNoteDraft] = useState('')
  const [settleUdhaarId, setSettleUdhaarId] = useState('')
  const [customCatDraft, setCustomCatDraft] = useState('')
  const [showSameDay, setShowSameDay] = useState(false)
  const [confirmBatchUdhaar, setConfirmBatchUdhaar] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)

  // Split mode state
  const [splitMode, setSplitMode] = useState(false)
  const [splitParts, setSplitParts] = useState<SplitPartInput[]>([])
  const [draftedForId, setDraftedForId] = useState<string | null>(null)

  const scopedIds = useMemo(
    () => new Set(scopedTransactions.map((t) => t.id)),
    [scopedTransactions],
  )

  const queue = useMemo(() => {
    return allTransactions.filter(
      (tx) =>
        scopedIds.has(tx.id) && isPendingMiscTransaction(tx, includeSkipped),
    )
  }, [allTransactions, scopedIds, includeSkipped])

  const activeTx = queue[0] ?? null

  const suggestion = useMemo(() => {
    if (!activeTx) return null
    return suggestClarification(activeTx, allTransactions, hints)
  }, [activeTx, allTransactions, hints])

  // Sync draft when the active transaction changes
  if (activeTx && draftedForId !== activeTx.id) {
    setDraftedForId(activeTx.id)
    setCounterpartyDraft(
      activeTx.counterpartyName || extractCounterpartyName(activeTx.description),
    )
    setDueDateDraft('')
    setNoteDraft(activeTx.clarificationNote ?? '')
    setSettleUdhaarId('')
    setCustomCatDraft('')
    setSplitMode(false)
    setSplitParts([])
    setConfirmBatchUdhaar(false)
    setFeedback(null)
    if (suggestion) {
      setSelectedKind(suggestion.kind)
      setSelectedCategory(suggestion.category)
    } else if (activeTx.type === 'credit') {
      setSelectedKind('borrow')
      setSelectedCategory('Udhaar')
    } else {
      setSelectedKind('expense')
      setSelectedCategory('Miscellaneous')
    }
  }

  const sameDayNeighbors = useMemo(() => {
    if (!activeTx) return []
    return allTransactions
      .filter((t) => t.id !== activeTx.id && t.date === activeTx.date)
      .slice(0, 3)
  }, [activeTx, allTransactions])

  const openUdhaarEntries = useMemo(() => {
    if (!activeTx) return []
    const wantType = selectedKind === 'repayment_given' ? 'borrowed' : 'lent'
    return allTransactions.filter((t) => t.type === wantType && !t.settled)
  }, [activeTx, allTransactions, selectedKind])

  const sameCounterpartyPeers = useMemo(() => {
    if (!activeTx) return []
    const key = normalizeCounterpartyKey(counterpartyDraft)
    if (!key || key === 'unknown') return []
    return queue.filter((t) => {
      if (t.id === activeTx.id) return false
      const otherKey = normalizeCounterpartyKey(
        t.counterpartyName || extractCounterpartyName(t.description),
      )
      return otherKey === key
    })
  }, [activeTx, counterpartyDraft, queue])

  const totalReclassified = undoStack.filter((u) => u.wasReclassified).length
  const totalUdhaarMovedPaise = undoStack.reduce(
    (s, u) => s + u.udhaarMovedPaise,
    0,
  )
  const currentSpendPaise = sessionInitialSpendPaise +
    undoStack.reduce((s, u) => s + u.deltaSpentPaise, 0)
  const spendDeltaPaise = currentSpendPaise - sessionInitialSpendPaise

  const isCredit = activeTx?.type === 'credit'
  const origPaise = activeTx ? toPaise(activeTx.amount) : 0
  const splitSumPaise = splitParts.reduce((s, p) => s + toPaise(p.amount), 0)
  const splitRemainingPaise = origPaise - splitSumPaise

  const handleSaveCurrent = useCallback(
    (override?: {
      kind?: TransactionKind
      category?: ExpenseCategory
      skip?: boolean
    }) => {
      if (!activeTx) return
      setFeedback(null)

      if (override?.skip) {
        const res = applyClarification(allTransactions, {
          transactionId: activeTx.id,
          kind: 'expense',
          category: 'Miscellaneous',
          counterpartyName: counterpartyDraft,
          reviewStatus: 'skipped',
        })
        onCommitTransactions(res.nextTransactions)
        setUndoStack((prev) => [...prev, res.undoEntry])
        return
      }

      if (splitMode) {
        if (splitParts.length < 2 || splitRemainingPaise !== 0) {
          setFeedback(
            `Split parts must sum to ${formatINR(fromPaise(origPaise))} (remaining: ${formatINR(Math.abs(fromPaise(splitRemainingPaise)))}).`,
          )
          return
        }
        const res = applyClarification(allTransactions, {
          transactionId: activeTx.id,
          kind: 'expense',
          category: 'Miscellaneous',
          counterpartyName: counterpartyDraft,
          clarificationNote: noteDraft,
          splitParts,
        })
        if (res.error) {
          setFeedback(res.error)
          return
        }
        onCommitTransactions(res.nextTransactions)
        setUndoStack((prev) => [...prev, res.undoEntry])
        return
      }

      const kind = override?.kind ?? selectedKind
      const category = override?.category ?? selectedCategory

      const res = applyClarification(allTransactions, {
        transactionId: activeTx.id,
        kind,
        category,
        counterpartyName: counterpartyDraft,
        clarificationNote: noteDraft,
        dueDate: dueDateDraft || undefined,
        settleUdhaarId: settleUdhaarId || undefined,
        reviewStatus: 'clarified',
      })
      if (res.error) {
        setFeedback(res.error)
        return
      }

      saveCounterpartyHint(counterpartyDraft, kind, category)
      setHints(loadCounterpartyHints())
      onCommitTransactions(res.nextTransactions)
      setUndoStack((prev) => [...prev, res.undoEntry])
    },
    [
      activeTx,
      allTransactions,
      counterpartyDraft,
      dueDateDraft,
      noteDraft,
      onCommitTransactions,
      origPaise,
      selectedCategory,
      selectedKind,
      settleUdhaarId,
      splitMode,
      splitParts,
      splitRemainingPaise,
    ],
  )

  const handleUndo = useCallback(() => {
    const last = undoStack[undoStack.length - 1]
    if (!last) return
    const restored = undoClarification(allTransactions, last)
    onCommitTransactions(restored)
    setUndoStack((prev) => prev.slice(0, -1))
    setDraftedForId(null)
    setFeedback('Reverted last clarification.')
  }, [allTransactions, onCommitTransactions, undoStack])

  const handleBatchApplySameCounterparty = () => {
    if (!activeTx || sameCounterpartyPeers.length === 0) return
    const isUdhaarKind =
      selectedKind === 'lend' ||
      selectedKind === 'borrow' ||
      selectedKind === 'repayment_given' ||
      selectedKind === 'repayment_received'
    if (isUdhaarKind && !confirmBatchUdhaar) {
      setConfirmBatchUdhaar(true)
      return
    }
    let working = allTransactions
    const targets = [activeTx, ...sameCounterpartyPeers]
    const entries: ClarificationUndoEntry[] = []
    for (const tx of targets) {
      const res = applyClarification(working, {
        transactionId: tx.id,
        kind: selectedKind,
        category: selectedCategory,
        counterpartyName: counterpartyDraft,
        clarificationNote: noteDraft,
        reviewStatus: 'clarified',
      })
      if (!res.error) {
        working = res.nextTransactions
        entries.push(res.undoEntry)
      }
    }
    saveCounterpartyHint(counterpartyDraft, selectedKind, selectedCategory)
    setHints(loadCounterpartyHints())
    onCommitTransactions(working)
    setUndoStack((prev) => [...prev, ...entries])
    setConfirmBatchUdhaar(false)
    setFeedback(`Applied to ${entries.length} transactions for "${counterpartyDraft}".`)
  }

  const handleStartSplitMode = () => {
    if (!activeTx) return
    const halfPaise = Math.floor(toPaise(activeTx.amount) / 2)
    const restPaise = toPaise(activeTx.amount) - halfPaise
    setSplitMode(true)
    setSplitParts([
      {
        amount: fromPaise(halfPaise),
        kind: 'expense',
        category: 'Food',
        person: counterpartyDraft,
      },
      {
        amount: fromPaise(restPaise),
        kind: isCredit ? 'borrow' : 'lend',
        category: 'Udhaar',
        person: counterpartyDraft,
      },
    ])
  }

  // Keyboard shortcuts (disabled while typing in input/textarea/select)
  useEffect(() => {
    if (!open || !activeTx) return
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const tag = target?.tagName?.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return
      }

      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        handleSaveCurrent()
        return
      }
      const lower = e.key.toLowerCase()
      if (lower === 's') {
        e.preventDefault()
        handleSaveCurrent({ skip: true })
        return
      }
      if (lower === 'z') {
        e.preventDefault()
        handleUndo()
        return
      }
      if (lower === 'm') {
        e.preventDefault()
        setSelectedKind('expense')
        setSelectedCategory('Miscellaneous')
        return
      }
      if (lower === 'l' && !isCredit) {
        e.preventDefault()
        setSelectedKind('lend')
        setSelectedCategory('Udhaar')
        return
      }
      if (lower === 'b') {
        e.preventDefault()
        if (isCredit) {
          setSelectedKind('borrow')
        } else {
          setSelectedKind('repayment_given')
        }
        setSelectedCategory('Udhaar')
        return
      }
      if (lower === 'f' && !isCredit) {
        e.preventDefault()
        setSelectedKind('family_transfer')
        setSelectedCategory('Transfer')
        return
      }

      const numShortcut = CLARIFY_EXPENSE_SHORTCUTS.find((s) => s.key === e.key)
      if (numShortcut && !isCredit) {
        e.preventDefault()
        setSelectedKind('expense')
        setSelectedCategory(numShortcut.category)
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, activeTx, isCredit, handleSaveCurrent, handleUndo, onClose])

  if (!open) return null

  const totalQueueCount = totalReclassified + queue.length
  const progressPct =
    totalQueueCount > 0 ? Math.round((totalReclassified / totalQueueCount) * 100) : 100
  const showUdhaarFields =
    selectedKind === 'lend' ||
    selectedKind === 'borrow' ||
    selectedKind === 'repayment_given' ||
    selectedKind === 'repayment_received'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Clarify Miscellaneous Transactions"
      onClick={onClose}
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-3 backdrop-blur-[2px] sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#263042] bg-[#11161f] text-slate-100 shadow-2xl"
      >
        {/* Header & Progress */}
        <div className="space-y-2.5 border-b border-[#1e2634] bg-[#0d1118] px-5 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              <h2 className="text-sm font-semibold text-white">
                {activeTx
                  ? `Clarify ${totalReclassified + 1} of ${Math.max(totalQueueCount, 1)}`
                  : 'All Caught Up!'}
              </h2>
              <button
                type="button"
                onClick={() => setIncludeSkipped((prev) => !prev)}
                className={`rounded-full border px-2.5 py-0.5 text-[10px] font-medium transition-colors ${
                  includeSkipped
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-[#263042] bg-[#11161f] text-slate-400 hover:text-slate-200'
                }`}
              >
                {includeSkipped ? 'Include Skipped' : 'All Pending'}
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Save progress and close"
              className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2230]">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {/* Live Impact Strip (exact integer paise) */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-300">
            <span className="tabular-nums">
              Spent:{' '}
              <span className="text-slate-400">
                {formatINR(fromPaise(sessionInitialSpendPaise))}
              </span>{' '}
              → <strong className="text-white">{formatINR(fromPaise(currentSpendPaise))}</strong>
              {spendDeltaPaise !== 0 && (
                <span
                  className={`ml-1 font-semibold ${
                    spendDeltaPaise < 0 ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  ({spendDeltaPaise < 0 ? '−' : '+'}
                  {formatINR(Math.abs(fromPaise(spendDeltaPaise)))})
                </span>
              )}
            </span>
            <span className="tabular-nums">
              Udhaar Moved:{' '}
              <strong className="text-sky-300">
                {formatINR(fromPaise(totalUdhaarMovedPaise))}
              </strong>
            </span>
            <span>
              Reclassified: <strong className="text-emerald-300">{totalReclassified}</strong>
            </span>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
          {!activeTx ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-[#1e2634] bg-[#0d1118] px-6 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <Check className="h-6 w-6" />
              </div>
              <h3 className="mt-3 text-base font-semibold text-white">
                All Miscellaneous transactions clarified
              </h3>
              <p className="mt-1 max-w-md text-xs text-slate-400">
                Your Spending Breakdown pie chart, Udhaar ledger, and Reports totals are now synced with exact integer paise math.
              </p>
              <button
                type="button"
                onClick={onDoneAndViewReport}
                className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Done &amp; View Report
              </button>
            </div>
          ) : (
            <>
              {/* Active Transaction Card */}
              <div className="space-y-3 rounded-xl border border-[#263042] bg-[#0d1118] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          isCredit
                            ? 'bg-green-500/15 text-green-300'
                            : 'bg-red-500/15 text-red-300'
                        }`}
                      >
                        {isCredit ? (
                          <ArrowDownLeft className="h-3 w-3" />
                        ) : (
                          <ArrowUpRight className="h-3 w-3" />
                        )}
                        {isCredit ? 'Money Received / Credit' : 'Money Sent / Debit'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDisplayDate(activeTx.date)}
                      </span>
                      {activeTx.refId && (
                        <span className="rounded bg-[#1a2230] px-1.5 py-0.5 font-mono text-[10px] text-slate-300">
                          Ref: {activeTx.refId}
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-[11px] leading-relaxed text-slate-300">
                      {activeTx.description}
                    </p>
                  </div>

                  <p className="text-2xl font-bold tabular-nums text-white">
                    {formatINR(activeTx.amount)}
                  </p>
                </div>

                {/* Editable Counterparty Name + Suggestion Chip */}
                <div className="flex flex-wrap items-end gap-3">
                  <label className="min-w-[200px] flex-1 space-y-1">
                    <span className="block text-[10px] font-medium text-slate-400">
                      Counterparty / Merchant Name
                    </span>
                    <input
                      type="text"
                      value={counterpartyDraft}
                      onChange={(e) => setCounterpartyDraft(e.target.value)}
                      className="w-full rounded-lg border border-[#263042] bg-[#11161f] px-3 py-1.5 text-xs text-white focus:border-emerald-500/50 focus:outline-none"
                    />
                  </label>

                  {suggestion && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedKind(suggestion.kind)
                        setSelectedCategory(suggestion.category)
                      }}
                      title={suggestion.confidenceReason}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {suggestion.label}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => (splitMode ? setSplitMode(false) : handleStartSplitMode())}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[11px] font-medium transition-colors ${
                      splitMode
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                        : 'border-[#263042] bg-[#11161f] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    <Split className="h-3.5 w-3.5" />
                    {splitMode ? 'Single Mode' : 'Split amount'}
                  </button>
                </div>

                {/* Same-Day Context Strip */}
                {sameDayNeighbors.length > 0 && (
                  <div className="border-t border-[#1e2634] pt-2.5">
                    <button
                      type="button"
                      onClick={() => setShowSameDay((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
                    >
                      {showSameDay ? (
                        <ChevronDown className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5" />
                      )}
                      Same-day context ({sameDayNeighbors.length} other row
                      {sameDayNeighbors.length === 1 ? '' : 's'} on {activeTx.date})
                    </button>
                    {showSameDay && (
                      <div className="mt-2 space-y-1">
                        {sameDayNeighbors.map((n) => (
                          <div
                            key={n.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#1e2634] bg-[#11161f] px-2.5 py-1.5 text-[11px]"
                          >
                            <span className="truncate text-slate-300">
                              {n.description}
                            </span>
                            <span className="shrink-0 tabular-nums text-slate-400">
                              {n.category} ·{' '}
                              <strong className="text-slate-100">
                                {formatINR(n.amount)}
                              </strong>
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Split Transaction Mode */}
              {splitMode ? (
                <div className="space-y-3 rounded-xl border border-sky-500/35 bg-sky-500/5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-sky-200">
                      Split {formatINR(activeTx.amount)} into 2+ parts
                    </p>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        splitRemainingPaise === 0
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-amber-500/15 text-amber-200'
                      }`}
                    >
                      Remaining: {formatINR(fromPaise(splitRemainingPaise))}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {splitParts.map((part, i) => (
                      <div
                        key={i}
                        className="grid grid-cols-1 gap-2 rounded-lg border border-[#263042] bg-[#0d1118] p-2.5 sm:grid-cols-12 sm:items-center"
                      >
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={part.amount}
                          onChange={(e) => {
                            const val = Number(e.target.value)
                            setSplitParts((prev) =>
                              prev.map((p, idx) =>
                                idx === i ? { ...p, amount: Number.isFinite(val) ? val : 0 } : p,
                              ),
                            )
                          }}
                          className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs tabular-nums text-white sm:col-span-3"
                        />
                        <select
                          value={part.kind}
                          onChange={(e) => {
                            const k = e.target.value as TransactionKind
                            setSplitParts((prev) =>
                              prev.map((p, idx) =>
                                idx === i
                                  ? {
                                      ...p,
                                      kind: k,
                                      category:
                                        k === 'lend' || k === 'borrow'
                                          ? 'Udhaar'
                                          : k === 'family_transfer'
                                            ? 'Transfer'
                                            : p.category === 'Udhaar'
                                              ? 'Food'
                                              : p.category,
                                    }
                                  : p,
                              ),
                            )
                          }}
                          className="rounded-md border border-[#263042] bg-[#11161f] px-2 py-1.5 text-xs text-white sm:col-span-3"
                        >
                          <option value="expense">Expense</option>
                          <option value="lend">Lend (Udhaar)</option>
                          <option value="borrow">Borrow (Udhaar)</option>
                          <option value="family_transfer">Transfer</option>
                        </select>
                        {part.kind === 'expense' ? (
                          <select
                            value={part.category}
                            onChange={(e) =>
                              setSplitParts((prev) =>
                                prev.map((p, idx) =>
                                  idx === i ? { ...p, category: e.target.value } : p,
                                ),
                              )
                            }
                            className="rounded-md border border-[#263042] bg-[#11161f] px-2 py-1.5 text-xs text-white sm:col-span-5"
                          >
                            {[
                              ...CLARIFY_EXPENSE_SHORTCUTS.map((s) => s.category),
                              ...customCategories,
                              'Miscellaneous',
                            ].map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder="Person name"
                            value={part.person ?? ''}
                            onChange={(e) =>
                              setSplitParts((prev) =>
                                prev.map((p, idx) =>
                                  idx === i ? { ...p, person: e.target.value } : p,
                                ),
                              )
                            }
                            className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-white sm:col-span-5"
                          />
                        )}
                        <button
                          type="button"
                          disabled={splitParts.length <= 2}
                          onClick={() =>
                            setSplitParts((prev) => prev.filter((_, idx) => idx !== i))
                          }
                          aria-label="Remove split part"
                          className="justify-self-end rounded p-1 text-slate-400 hover:text-red-300 disabled:opacity-30 sm:col-span-1"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setSplitParts((prev) => [
                        ...prev,
                        {
                          amount: Math.max(0, fromPaise(splitRemainingPaise)),
                          kind: 'expense',
                          category: 'Food',
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add split part
                  </button>
                </div>
              ) : (
                <>
                  {/* Direction-Aware Shortcut Chips */}
                  {isCredit ? (
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Classify Incoming Credit
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {CREDIT_OPTIONS.map((opt) => {
                          const active =
                            selectedKind === opt.kind &&
                            selectedCategory === opt.category
                          return (
                            <button
                              key={`${opt.kind}-${opt.category}`}
                              type="button"
                              onClick={() => {
                                setSelectedKind(opt.kind)
                                setSelectedCategory(opt.category)
                              }}
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                                active
                                  ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                                  : 'border-[#263042] bg-[#0d1118] text-slate-200 hover:border-slate-500'
                              }`}
                            >
                              {opt.label}
                              {opt.keycap && (
                                <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                                  {opt.keycap}
                                </kbd>
                              )}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Expense Categories
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {CLARIFY_EXPENSE_SHORTCUTS.map((sc) => {
                            const active =
                              selectedKind === 'expense' &&
                              selectedCategory === sc.category
                            return (
                              <button
                                key={sc.category}
                                type="button"
                                onClick={() => {
                                  setSelectedKind('expense')
                                  setSelectedCategory(sc.category)
                                }}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                  active
                                    ? 'border-emerald-500/60 bg-emerald-500/20 text-emerald-200'
                                    : 'border-[#263042] bg-[#0d1118] text-slate-200 hover:border-slate-500'
                                }`}
                              >
                                <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                                  {sc.key}
                                </kbd>
                                {sc.label}
                              </button>
                            )
                          })}

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKind('expense')
                              setSelectedCategory('Miscellaneous')
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              selectedKind === 'expense' &&
                              selectedCategory === 'Miscellaneous'
                                ? 'border-slate-400 bg-slate-700/40 text-white'
                                : 'border-[#263042] bg-[#0d1118] text-slate-300 hover:border-slate-500'
                            }`}
                          >
                            <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                              M
                            </kbd>
                            Keep Misc
                          </button>
                        </div>

                        {/* Quick Custom Category Input */}
                        {onAddCustomCategory && (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <input
                              type="text"
                              value={customCatDraft}
                              onChange={(e) => setCustomCatDraft(e.target.value)}
                              placeholder="+ Custom category"
                              className="w-44 rounded-lg border border-[#263042] bg-[#0d1118] px-2.5 py-1 text-[11px] text-white placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
                            />
                            {customCatDraft.trim() && (
                              <button
                                type="button"
                                onClick={() => {
                                  const clean = customCatDraft.trim()
                                  onAddCustomCategory(clean)
                                  setSelectedKind('expense')
                                  setSelectedCategory(clean)
                                  setCustomCatDraft('')
                                }}
                                className="rounded-md bg-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-300 hover:bg-emerald-500/30"
                              >
                                Use &ldquo;{customCatDraft.trim()}&rdquo;
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Non-Expense (Excluded from Personal Spend)
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKind('lend')
                              setSelectedCategory('Udhaar')
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              selectedKind === 'lend'
                                ? 'border-green-500/60 bg-green-500/20 text-green-200'
                                : 'border-[#263042] bg-[#0d1118] text-green-300 hover:border-green-500/40'
                            }`}
                          >
                            <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                              L
                            </kbd>
                            Lend (Udhaar Given)
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKind('repayment_given')
                              setSelectedCategory('Udhaar')
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              selectedKind === 'repayment_given'
                                ? 'border-sky-500/60 bg-sky-500/20 text-sky-200'
                                : 'border-[#263042] bg-[#0d1118] text-sky-300 hover:border-sky-500/40'
                            }`}
                          >
                            <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                              B
                            </kbd>
                            Repay Borrowed
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedKind('family_transfer')
                              setSelectedCategory('Transfer')
                            }}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                              selectedKind === 'family_transfer'
                                ? 'border-slate-400 bg-slate-600/30 text-white'
                                : 'border-[#263042] bg-[#0d1118] text-slate-200 hover:border-slate-500'
                            }`}
                          >
                            <kbd className="rounded bg-[#1a2230] px-1.5 py-0.5 text-[10px] text-slate-400">
                              F
                            </kbd>
                            Family / Self-Transfer
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Inline Udhaar Fields */}
                  {showUdhaarFields && (
                    <div className="grid gap-3 rounded-xl border border-[#263042] bg-[#0d1118] p-3.5 sm:grid-cols-3">
                      <label className="space-y-1">
                        <span className="block text-[10px] font-medium text-slate-400">
                          Person / Friend Name
                        </span>
                        <input
                          type="text"
                          value={counterpartyDraft}
                          onChange={(e) => setCounterpartyDraft(e.target.value)}
                          className="w-full rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                      <label className="space-y-1">
                        <span className="block text-[10px] font-medium text-slate-400">
                          Due Date (optional)
                        </span>
                        <input
                          type="date"
                          value={dueDateDraft}
                          onChange={(e) => setDueDateDraft(e.target.value)}
                          className="w-full rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-white"
                        />
                      </label>
                      {(selectedKind === 'repayment_given' ||
                        selectedKind === 'repayment_received') && (
                        <label className="space-y-1">
                          <span className="block text-[10px] font-medium text-slate-400">
                            Settle Open Udhaar
                          </span>
                          <select
                            value={settleUdhaarId}
                            onChange={(e) => setSettleUdhaarId(e.target.value)}
                            className="w-full rounded-lg border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-white"
                          >
                            <option value="">Create settled entry</option>
                            {openUdhaarEntries.map((u) => (
                              <option key={u.id} value={u.id}>
                                {u.person || u.description} — {formatINR(u.amount)} ({u.date})
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                    </div>
                  )}

                  {/* Optional Note */}
                  <label className="block space-y-1">
                    <span className="text-[10px] font-medium text-slate-400">
                      Clarification Note (optional)
                    </span>
                    <input
                      type="text"
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="e.g., Hostel mess fees, split dinner with Ravi..."
                      className="w-full rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
                    />
                  </label>

                  {/* Batch Helper for Same Counterparty */}
                  {sameCounterpartyPeers.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-[11px] text-sky-100">
                      <span>
                        Also <strong>{sameCounterpartyPeers.length}</strong> more pending with{' '}
                        <strong>&ldquo;{counterpartyDraft}&rdquo;</strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleBatchApplySameCounterparty}
                        className="rounded-md bg-sky-500 px-2.5 py-1 font-semibold text-slate-950 hover:bg-sky-400"
                      >
                        {confirmBatchUdhaar
                          ? `Confirm bulk Udhaar (${sameCounterpartyPeers.length + 1})`
                          : 'Apply to all'}
                      </button>
                    </div>
                  )}
                </>
              )}

              {feedback && (
                <p className="text-[11px] font-medium text-amber-300">{feedback}</p>
              )}
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1e2634] bg-[#0d1118] px-5 py-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={handleUndo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#11161f] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#1a2230] disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Back / Undo
              <kbd className="rounded bg-[#1a2230] px-1 text-[9px] text-slate-400">Z</kbd>
            </button>
            <button
              type="button"
              onClick={onDoneAndViewReport}
              className="rounded-lg border border-[#263042] bg-[#11161f] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
            >
              Done &amp; View Report
            </button>
          </div>

          {activeTx && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleSaveCurrent({ skip: true })}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#263042] bg-[#11161f] px-3 py-2 text-xs font-medium text-slate-300 hover:text-white"
              >
                <SkipForward className="h-3.5 w-3.5" />
                Skip
                <kbd className="rounded bg-[#1a2230] px-1 text-[9px] text-slate-400">S</kbd>
              </button>
              <button
                type="button"
                onClick={() => handleSaveCurrent()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <Check className="h-3.5 w-3.5" />
                Save &amp; Next
                <kbd className="rounded bg-emerald-600/40 px-1 text-[9px] text-slate-950">↵</kbd>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
