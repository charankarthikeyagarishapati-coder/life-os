import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import {
  DEFAULT_EXPENSE_CATEGORIES,
  getCategoryMeta,
} from '../../data/moneyConstants'

interface CustomCategoriesCardProps {
  customCategories: string[]
  onAddCategory: (name: string) => void
  onDeleteCategory: (name: string) => void
}

export function CustomCategoriesCard({
  customCategories,
  onAddCategory,
  onDeleteCategory,
}: CustomCategoriesCardProps) {
  const [name, setName] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = name.trim()
    if (!clean) return
    onAddCategory(clean)
    setName('')
  }

  return (
    <section
      aria-label="Custom categories manager"
      className="space-y-4 rounded-xl border border-[#1e2634] bg-[#11161f] p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            Categories
          </h2>
          <p className="text-xs text-slate-400">
            Built-in categories plus any custom categories synced across charts, filters, and budgets.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New category..."
            aria-label="New custom category name"
            className="w-44 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/60 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!name.trim()}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Add
          </button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {DEFAULT_EXPENSE_CATEGORIES.map((cat) => {
          const meta = getCategoryMeta(cat, customCategories)
          return (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#1e2634] bg-[#0d1118] px-2.5 py-1 text-xs font-medium text-slate-300"
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              {cat}
              <span className="text-[10px] text-slate-500">Default</span>
            </span>
          )
        })}

        {customCategories.map((cat) => {
          const meta = getCategoryMeta(cat, customCategories)
          return (
            <span
              key={cat}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#263042] bg-[#151c27] pl-2.5 pr-1 py-1 text-xs font-medium text-slate-100"
            >
              <span className={`h-2 w-2 rounded-full ${meta.dotClass}`} />
              {cat}
              <button
                type="button"
                onClick={() => onDeleteCategory(cat)}
                aria-label={`Delete category ${cat}`}
                className="ml-0.5 rounded p-0.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          )
        })}
      </div>
    </section>
  )
}
