import { useState } from 'react'
import { X, Save } from 'lucide-react'
import { DEFAULT_EXPENSE_CATEGORIES } from '../../data/moneyConstants'
import { normalizeMerchantKey } from '../../services/moneyParser'
import type {
  ExpenseCategory,
  Transaction,
  TransactionType,
} from '../../types/money'

interface TransactionEditModalProps {
  transaction: Transaction
  availableCategories?: ExpenseCategory[]
  onSave: (updated: Transaction) => void
  onClose: () => void
}

export function TransactionEditModal({
  transaction,
  availableCategories = DEFAULT_EXPENSE_CATEGORIES,
  onSave,
  onClose,
}: TransactionEditModalProps) {
  const [date, setDate] = useState(transaction.date)
  const [time, setTime] = useState(transaction.time)
  const [type, setType] = useState<TransactionType>(transaction.type)
  const [description, setDescription] = useState(transaction.description)
  const [person, setPerson] = useState(transaction.person ?? '')
  const [amount, setAmount] = useState(String(transaction.amount))
  const [category, setCategory] = useState<ExpenseCategory>(
    transaction.category === 'Udhaar' ? 'Miscellaneous' : transaction.category,
  )
  const [notes, setNotes] = useState(transaction.notes)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsedAmount = Number(amount)
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Enter a valid amount greater than ₹0.')
      return
    }
    const cleanDesc = description.trim()
    const cleanPerson = person.trim()
    if (type !== 'expense' && !cleanPerson) {
      setError('Enter a person name for Udhaar entries.')
      return
    }
    if (type === 'expense' && !cleanDesc) {
      setError('Enter a shop or description.')
      return
    }

    const finalDescription =
      type === 'borrowed'
        ? `Borrowed from ${cleanPerson}`
        : type === 'lent'
          ? `Lent to ${cleanPerson}`
          : cleanDesc

    onSave({
      ...transaction,
      date,
      time,
      type,
      amount: Math.round(parsedAmount * 100) / 100,
      description: finalDescription,
      person: type === 'expense' ? undefined : cleanPerson,
      merchantKey: normalizeMerchantKey(
        type === 'expense' ? cleanDesc : cleanPerson,
      ),
      category: type === 'expense' ? category : 'Udhaar',
      notes,
      settled: type === 'expense' ? undefined : transaction.settled ?? false,
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Edit transaction"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-700/80 bg-slate-900 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-100">
            Edit Transaction
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Type selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'expense', label: 'Expense' },
                { value: 'borrowed', label: 'Borrowed (I Owe)' },
                { value: 'lent', label: 'Lent (Owed to Me)' },
              ] as const
            ).map((opt) => {
              const active = type === opt.value
              const activeClass =
                opt.value === 'borrowed'
                  ? 'border-red-500/40 bg-red-500/15 text-red-300'
                  : opt.value === 'lent'
                    ? 'border-green-500/40 bg-green-500/15 text-green-300'
                    : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setType(opt.value)}
                  className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-all ${
                    active
                      ? activeClass
                      : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-400">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-medium text-slate-400">Time</span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
              />
            </label>
          </div>

          {type === 'expense' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1">
                <span className="text-xs font-medium text-slate-400">
                  Shop / Description
                </span>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="e.g. Hari Fuel Station"
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-medium text-slate-400">
                  Category
                </span>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
                >
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-400">
                Person Name
              </span>
              <input
                type="text"
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="e.g. Nani, Hari"
                className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-400">Amount (₹)</span>
            <input
              type="number"
              min="1"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-400">
              Notes / Remarks
            </span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note..."
              className="w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500/50 focus:outline-none"
            />
          </label>

          {error && <p className="text-xs font-medium text-red-400">{error}</p>}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-slate-950 px-4 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
            >
              <Save className="h-3.5 w-3.5" />
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
