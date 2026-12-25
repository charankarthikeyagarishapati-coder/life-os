import type { NavItem } from '../types/navigation'

interface PageHeaderProps {
  item: NavItem
}

export function PageHeader({ item }: PageHeaderProps) {
  const isCyan = item.accent === 'cyan'

  return (
    <header className="flex flex-col gap-3 border-b border-slate-800/70 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <span
          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide ${
            isCyan
              ? 'border-cyan-500/25 bg-cyan-500/10 text-cyan-300'
              : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              isCyan ? 'bg-cyan-400' : 'bg-emerald-400'
            }`}
          />
          {item.eyebrow}
        </span>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-50 sm:text-3xl">
          {item.title}
        </h1>
        <p className="max-w-2xl text-sm text-slate-400 sm:text-[15px]">
          {item.description}
        </p>
      </div>

      <div className="flex items-center gap-2 self-start sm:self-end">
        <span className="rounded-lg border border-slate-800 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-400">
          Scaffold Ready
        </span>
      </div>
    </header>
  )
}
