import { Layers } from 'lucide-react'
import type { NavItem } from '../types/navigation'

interface PlaceholderCardProps {
  item: NavItem
}

export function PlaceholderCard({ item }: PlaceholderCardProps) {
  const Icon = item.icon
  const isCyan = item.accent === 'cyan'

  return (
    <section
      aria-label={`${item.title} placeholder`}
      className="relative overflow-hidden rounded-2xl border border-slate-800/80 bg-slate-900/60 p-6 shadow-2xl shadow-black/25 sm:p-8"
    >
      {/* Subtle top accent hairline */}
      <div
        aria-hidden="true"
        className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${
          isCyan ? 'via-cyan-400/50' : 'via-emerald-400/50'
        } to-transparent`}
      />

      {/* Ambient corner glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none -right-24 -top-24 h-64 w-64 rounded-full blur-3xl opacity-15 absolute ${
          isCyan ? 'bg-cyan-500' : 'bg-emerald-500'
        }`}
      />

      <div className="relative flex flex-col gap-6 sm:flex-row sm:items-start">
        <div
          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border ${
            isCyan
              ? 'border-cyan-500/25 bg-cyan-500/10 text-cyan-400'
              : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
          }`}
        >
          <Icon className="h-6 w-6" />
        </div>

        <div className="flex-1 space-y-4">
          <div className="space-y-2">
            <h2 className="text-lg font-semibold text-slate-100">
              {item.placeholderTitle}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slate-400">
              {item.placeholderDescription}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 mr-1">
              <Layers className="h-3.5 w-3.5" />
              Upcoming blocks:
            </span>
            {item.plannedModules.map((moduleName) => (
              <span
                key={moduleName}
                className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-1 text-xs font-medium text-slate-300"
              >
                {moduleName}
              </span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
