import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { Activity } from 'lucide-react'
import {
  formatShortDate,
  getActiveMinutes,
  shiftDateISO,
} from '../../data/productivityConstants'
import type { ProductivityLogsMap } from '../../types/productivity'

interface SevenDayTrendChartProps {
  logs: ProductivityLogsMap
  todayISO: string
}

interface TrendPoint {
  label: string
  activeMinutes: number
  joggingMin: number
  badmintonMin: number
  focusScore: number
}

interface CustomTooltipProps {
  active?: boolean
  payload?: Array<{ payload: TrendPoint }>
}

function TrendTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null
  const pt = payload[0].payload
  return (
    <div className="rounded-xl border border-slate-600 bg-slate-950/95 px-3.5 py-2.5 shadow-xl">
      <p className="text-xs font-bold text-white">{pt.label}</p>
      <div className="mt-1.5 space-y-1 text-xs">
        <p className="font-semibold text-emerald-300">
          Active Minutes: {pt.activeMinutes} min
          <span className="font-normal text-slate-300">
            {' '}
            (Jog {pt.joggingMin}m + Bad {pt.badmintonMin}m)
          </span>
        </p>
        <p className="font-semibold text-cyan-300">
          Focus Score: {pt.focusScore} / 5
        </p>
      </div>
    </div>
  )
}

export function SevenDayTrendChart({
  logs,
  todayISO,
}: SevenDayTrendChartProps) {
  const data: TrendPoint[] = Array.from({ length: 7 }, (_, idx) => {
    const iso = shiftDateISO(todayISO, -(6 - idx))
    const log = logs[iso]
    return {
      label: formatShortDate(iso),
      activeMinutes: getActiveMinutes(log),
      joggingMin: log?.jogging.completed ? log.jogging.durationMin : 0,
      badmintonMin: log?.badminton.completed ? log.badminton.durationMin : 0,
      focusScore: log?.focusScore ?? 0,
    }
  })

  const avgActive = Math.round(
    data.reduce((sum, d) => sum + d.activeMinutes, 0) / data.length,
  )
  const avgFocus = (
    data.reduce((sum, d) => sum + d.focusScore, 0) / data.length
  ).toFixed(1)

  return (
    <section
      aria-label="7-day active minutes versus focus trend chart"
      className="space-y-4 rounded-2xl border border-slate-700/80 bg-slate-900 p-5 shadow-xl shadow-black/30 sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-emerald-400/40 bg-emerald-500/15 text-emerald-300">
            <Activity className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-base font-bold text-white">
              7-Day Activity vs Focus Trend
            </h2>
            <p className="text-xs text-slate-300">
              Daily Active Minutes (Jogging + Badminton) compared against Focus
              Score (1–5).
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 tabular-nums">
            Avg Active: {avgActive} min
          </span>
          <span className="rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-xs font-bold text-cyan-200 tabular-nums">
            Avg Focus: {avgFocus}/5
          </span>
        </div>
      </div>

      <div className="h-72 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart
            data={data}
            margin={{ top: 10, right: 12, left: -8, bottom: 4 }}
          >
            <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
            <XAxis
              dataKey="label"
              tick={{ fill: '#cbd5e1', fontSize: 12 }}
              axisLine={{ stroke: '#334155' }}
              tickLine={{ stroke: '#334155' }}
            />
            <YAxis
              yAxisId="left"
              tick={{ fill: '#6ee7b7', fontSize: 12 }}
              axisLine={{ stroke: '#334155' }}
              tickLine={{ stroke: '#334155' }}
              label={{
                value: 'Minutes',
                angle: -90,
                position: 'insideLeft',
                fill: '#6ee7b7',
                fontSize: 11,
                offset: 18,
              }}
            />
            <YAxis
              yAxisId="right"
              orientation="right"
              domain={[0, 5]}
              ticks={[1, 2, 3, 4, 5]}
              tick={{ fill: '#67e8f9', fontSize: 12 }}
              axisLine={{ stroke: '#334155' }}
              tickLine={{ stroke: '#334155' }}
              label={{
                value: 'Focus (1–5)',
                angle: 90,
                position: 'insideRight',
                fill: '#67e8f9',
                fontSize: 11,
                offset: 14,
              }}
            />
            <Tooltip content={<TrendTooltip />} />
            <Legend
              wrapperStyle={{ fontSize: 12, color: '#e2e8f0', paddingTop: 8 }}
            />
            <Bar
              yAxisId="left"
              dataKey="activeMinutes"
              name="Active Minutes (Jog + Bad)"
              fill="#10b981"
              fillOpacity={0.78}
              radius={[8, 8, 0, 0]}
              barSize={30}
            />
            <Line
              yAxisId="right"
              type="monotone"
              dataKey="focusScore"
              name="Focus Score (1–5)"
              stroke="#22d3ee"
              strokeWidth={3}
              dot={{ r: 5, fill: '#22d3ee', stroke: '#020617', strokeWidth: 2 }}
              activeDot={{ r: 7, fill: '#67e8f9' }}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </section>
  )
}
