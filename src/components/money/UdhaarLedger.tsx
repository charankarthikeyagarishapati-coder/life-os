import { useState } from 'react'
import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Plus,
  Users,
} from 'lucide-react'
import { formatDisplayDate, formatINR, getTodayISO } from '../../data/moneyConstants'
import type { Transaction, UdhaarBalance } from '../../types/money'

interface UdhaarLedgerProps {
  balances: UdhaarBalance[]
  onMarkSettled: (personKey: string) => void
  onQuickAddUdhaar: (entry: {
    type: 'borrowed' | 'lent'
    person: string
    amount: number
    date: string
    notes: string
  }) => void
  onFilterByType: (type: 'Borrowed' | 'Lent') => void
}

export function UdhaarLedger({
  balances,
  onMarkSettled,
  onQuickAddUdhaar,
  onFilterByType,
}: UdhaarLedgerProps) {
  const [showForm, setShowForm] = useState(false)
  const [type, setType] = useState<'borrowed' | 'lent'>('borrowed')
  const [person, setPerson] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(getTodayISO())
  const [notes, setNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  // Totals across unsettled friend net balances
  const totalIOwe = balances
    .filter((b) => b.netBalance < 0)
    .reduce((sum, b) => sum + Math.abs(b.netBalance), 0)
  const totalOwedToMe = balances
    .filter((b) => b.netBalance > 0)
    .reduce((sum, b) => sum + b.netBalance, 0)
  const overallNet = totalOwedToMe - totalIOwe

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const cleanPerson = person.trim()
    const parsedAmount = Number(amount)
    if (!cleanPerson) {
      setFormError('Enter a friend or person name.')
      return
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Enter a valid amount greater than ₹0.')
      return
    }
    onQuickAddUdhaar({
      type,
      person: cleanPerson,
      amount: Math.round(parsedAmount * 100) / 100,
      date,
      notes: notes.trim(),
    })
    setPerson('')
    setAmount('')
    setNotes('')
    setFormError(null)
    setShowForm(false)
  }

  return (
    <section
      aria-label="Udhaar borrow and lend ledger"
      className="space-y-5 rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-2xl shadow-black/25 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-800/70 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 text-cyan-400">
            <Users className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Udhaar Ledger (Borrow &amp; Lend)
            </h2>
            <p className="text-xs text-slate-400">
              Kept separate from spending reports •{' '}
              <span className="font-medium text-red-400">Red = I owe</span> •{' '}
              <span className="font-medium text-green-400">Green = Owed to me</span>
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((prev) => !prev)}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-100 transition-colors hover:border-cyan-500/40 hover:text-cyan-300"
        >
          <Plus className="h-3.5 w-3.5" />
          {showForm ? 'Close Form' : 'Quick Add Udhaar'}
        </button>
      </div>

      {/* Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onFilterByType('Borrowed')}
          className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-left transition-colors hover:bg-red-500/15"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-red-300">
              Total I Owe
            </span>
            <ArrowDownLeft className="h-4 w-4 text-red-400" />
          </div>
          <p className="mt-1 text-xl font-bold text-red-400 tabular-nums">
            {formatINR(totalIOwe)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onFilterByType('Lent')}
          className="rounded-xl border border-green-500/30 bg-green-500/10 p-4 text-left transition-colors hover:bg-green-500/15"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-green-300">
              Owed to Me
            </span>
            <ArrowUpRight className="h-4 w-4 text-green-400" />
          </div>
          <p className="mt-1 text-xl font-bold text-green-400 tabular-nums">
            {formatINR(totalOwedToMe)}
          </p>
        </button>

        <div
          className={`rounded-xl border p-4 ${
            overallNet < 0
              ? 'border-red-500/30 bg-red-500/10'
              : overallNet > 0
                ? 'border-green-500/30 bg-green-500/10'
                : 'border-slate-800 bg-slate-950/60'
          }`}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Net Udhaar Position
          </span>
          <p
            className={`mt-1 text-xl font-bold tabular-nums ${
              overallNet < 0
                ? 'text-red-400'
                : overallNet > 0
                  ? 'text-green-400'
                  : 'text-slate-300'
            }`}
          >
            {overallNet > 0 ? '+' : overallNet < 0 ? '−' : ''}
            {formatINR(overallNet)}
          </p>
        </div>
      </div>

      {/* Quick Add Udhaar Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-700/80 bg-slate-950/80 p-4 space-y-3"
        >
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div className="grid grid-cols-2 gap-1.5 sm:col-span-2 lg:col-span-1">
              <button
                type="button"
                onClick={() => setType('borrowed')}
                className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                  type === 'borrowed'
                    ? 'border-red-500/50 bg-red-500/20 text-red-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                Borrowed
              </button>
              <button
                type="button"
                onClick={() => setType('lent')}
                className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                  type === 'lent'
                    ? 'border-green-500/50 bg-green-500/20 text-green-300'
                    : 'border-slate-800 bg-slate-900 text-slate-400'
                }`}
              >
                Lent
              </button>
            </div>

            <input
              type="text"
              list="udhaar-friends"
              value={person}
              onChange={(e) => setPerson(e.target.value)}
              placeholder="Friend name (e.g. Nani)"
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
            <datalist id="udhaar-friends">
              {balances.map((b) => (
                <option key={b.personKey} value={b.person} />
              ))}
            </datalist>

            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (₹)"
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />

            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 focus:border-cyan-500/50 focus:outline-none"
            />

            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note"
              className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500/50 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {formError ? (
              <p className="text-xs font-medium text-red-400">{formError}</p>
            ) : (
              <span className="text-[11px] text-slate-500">
                {type === 'borrowed'
                  ? 'Recorded in RED as money you owe.'
                  : 'Recorded in GREEN as money owed to you.'}
              </span>
            )}
            <button
              type="submit"
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold text-slate-950 transition-colors ${
                type === 'borrowed'
                  ? 'bg-red-400 hover:bg-red-300'
                  : 'bg-green-400 hover:bg-green-300'
              }`}
            >
              Add {type === 'borrowed' ? 'Borrowed' : 'Lent'} Entry
            </button>
          </div>
        </form>
      )}

      {/* Per-Friend Balance Cards */}
      {balances.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-950/40 px-4 py-8 text-center text-sm text-slate-500">
          No Udhaar entries yet. Use the Quick Add button or write &ldquo;borrowed
          500 from Nani&rdquo; in the Daily Note Parser.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {balances.map((entry) => {
            const iOwe = entry.netBalance < 0
            const owedToMe = entry.netBalance > 0
            const isSettled = entry.unsettledCount === 0 || entry.netBalance === 0

            const cardBorder = iOwe
              ? 'border-red-500/35 bg-red-950/20'
              : owedToMe
                ? 'border-green-500/35 bg-green-950/20'
                : 'border-slate-800/80 bg-slate-950/50'

            const latestTx: Transaction | undefined = entry.transactions[0]

            return (
              <article
                key={entry.personKey}
                className={`flex flex-col justify-between gap-4 rounded-xl border p-4 transition-colors ${cardBorder}`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">
                        {entry.person}
                      </h3>
                      <p className="text-[11px] font-medium">
                        {iOwe ? (
                          <span className="text-red-400">I owe {entry.person}</span>
                        ) : owedToMe ? (
                          <span className="text-green-400">
                            {entry.person} owes me
                          </span>
                        ) : (
                          <span className="text-slate-400">All settled up</span>
                        )}
                      </p>
                    </div>

                    <div className="text-right">
                      <p
                        className={`text-lg font-bold tabular-nums ${
                          iOwe
                            ? 'text-red-400'
                            : owedToMe
                              ? 'text-green-400'
                              : 'text-slate-400'
                        }`}
                      >
                        {owedToMe ? '+' : iOwe ? '−' : ''}
                        {formatINR(entry.netBalance)}
                      </p>
                    </div>
                  </div>

                  {/* Breakdown */}
                  <div className="grid grid-cols-2 gap-2 text-[11px]">
                    <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-2.5 py-1.5">
                      <span className="text-red-300/80">Borrowed: </span>
                      <span className="font-semibold text-red-400 tabular-nums">
                        {formatINR(entry.totalBorrowed)}
                      </span>
                    </div>
                    <div className="rounded-lg border border-green-500/20 bg-green-500/10 px-2.5 py-1.5">
                      <span className="text-green-300/80">Lent: </span>
                      <span className="font-semibold text-green-400 tabular-nums">
                        {formatINR(entry.totalLent)}
                      </span>
                    </div>
                  </div>

                  {latestTx && (
                    <p className="truncate text-[11px] text-slate-400">
                      Latest ({formatDisplayDate(latestTx.date)}):{' '}
                      <span
                        className={
                          latestTx.type === 'borrowed'
                            ? 'text-red-300'
                            : 'text-green-300'
                        }
                      >
                        {latestTx.type === 'borrowed' ? 'Borrowed' : 'Lent'}{' '}
                        {formatINR(latestTx.amount)}
                      </span>
                      {latestTx.notes ? ` — ${latestTx.notes}` : ''}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between border-t border-slate-800/60 pt-3">
                  <span className="text-[11px] text-slate-500">
                    {entry.unsettledCount > 0
                      ? `${entry.unsettledCount} open record${entry.unsettledCount === 1 ? '' : 's'}`
                      : `${entry.totalCount} settled`}
                  </span>

                  <button
                    type="button"
                    disabled={isSettled}
                    onClick={() => onMarkSettled(entry.personKey)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                      isSettled
                        ? 'cursor-default border border-slate-800 bg-slate-900 text-slate-500'
                        : iOwe
                          ? 'bg-red-500/20 text-red-200 ring-1 ring-inset ring-red-500/35 hover:bg-red-500/30'
                          : 'bg-green-500/20 text-green-200 ring-1 ring-inset ring-green-500/35 hover:bg-green-500/30'
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {isSettled ? 'Settled' : 'Mark Settled'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </section>
  )
}
