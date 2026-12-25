import type { MouseEvent, ReactNode } from 'react'
import { useVisuals } from '../../context/useVisuals'

export interface KpiCardItem {
  id: string
  label: string
  value: ReactNode
  meta?: ReactNode
  valueClassName?: string
  accentBorderClass?: string
}

interface KpiStripProps {
  /** Strictly 3 cards in the top KPI row for calm visual hierarchy. */
  items: [KpiCardItem, KpiCardItem, KpiCardItem]
}

function MagneticKpiCard({
  item,
  allowTilt,
}: {
  item: KpiCardItem
  allowTilt: boolean
}) {
  const handleMove = (e: MouseEvent<HTMLElement>) => {
    if (!allowTilt) return
    const rect = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - rect.left) / rect.width - 0.5
    const py = (e.clientY - rect.top) / rect.height - 0.5
    e.currentTarget.style.transform = `perspective(700px) rotateX(${(-py * 6).toFixed(2)}deg) rotateY(${(px * 6).toFixed(2)}deg) translateY(-1px)`
  }

  const handleLeave = (e: MouseEvent<HTMLElement>) => {
    e.currentTarget.style.transform = ''
  }

  return (
    <article
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      className={`glass-card kpi-magnetic flex flex-col justify-between gap-2 rounded-xl px-5 py-4 ${item.accentBorderClass ?? ''}`}
    >
      <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
        {item.label}
      </p>
      <div
        className={`font-display text-2xl font-bold tracking-tight tabular-nums ${item.valueClassName ?? ''}`}
        style={item.valueClassName ? undefined : { color: 'var(--text-primary)' }}
      >
        {item.value}
      </div>
      {item.meta && (
        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {item.meta}
        </div>
      )}
    </article>
  )
}

export function KpiStrip({ items }: KpiStripProps) {
  const { motionMode } = useVisuals()
  const allowTilt = motionMode === 'full'

  return (
    <section
      aria-label="Key metrics"
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      {items.map((item) => (
        <MagneticKpiCard key={item.id} item={item} allowTilt={allowTilt} />
      ))}
    </section>
  )
}
