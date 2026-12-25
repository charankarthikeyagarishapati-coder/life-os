import type { RoutineBlock } from '../../types/planner'

function parseSingleTimeToMinutes(raw: string): number | null {
  const m = /(\d{1,2})(?::(\d{2}))?\s*(am|pm)/i.exec(raw.trim())
  if (!m) return null
  let hour = Number(m[1])
  const min = m[2] ? Number(m[2]) : 0
  const meridiem = m[3].toLowerCase()
  if (meridiem === 'pm' && hour < 12) hour += 12
  if (meridiem === 'am' && hour === 12) hour = 0
  if (hour < 0 || hour > 23 || min < 0 || min > 59) return null
  return hour * 60 + min
}

export function parseSlotRange(timeLabel: string): {
  startMin: number
  endMin: number
} | null {
  const parts = timeLabel.split(/[–-]/).map((p) => p.trim())
  if (parts.length >= 2) {
    const start = parseSingleTimeToMinutes(parts[0])
    const end = parseSingleTimeToMinutes(parts[1])
    if (start !== null && end !== null && end > start) {
      return { startMin: start, endMin: end }
    }
  }
  const single = parseSingleTimeToMinutes(timeLabel)
  if (single !== null) {
    return { startMin: single, endMin: single + 15 }
  }
  return null
}

export interface LiveSlotInfo {
  currentBlock: RoutineBlock | null
  nextBlock: RoutineBlock | null
  progressPct: number
}

export function detectLiveRoutineSlot(
  blocks: RoutineBlock[],
  nowMinutes: number,
): LiveSlotInfo {
  let currentBlock: RoutineBlock | null = null
  let nextBlock: RoutineBlock | null = null
  let progressPct = 0

  const ranged = blocks
    .map((block) => ({ block, range: parseSlotRange(block.timeLabel) }))
    .filter(
      (item): item is { block: RoutineBlock; range: { startMin: number; endMin: number } } =>
        item.range !== null,
    )
    .sort((a, b) => a.range.startMin - b.range.startMin)

  for (let i = 0; i < ranged.length; i++) {
    const { block, range } = ranged[i]
    if (nowMinutes >= range.startMin && nowMinutes < range.endMin) {
      currentBlock = block
      progressPct = Math.round(
        ((nowMinutes - range.startMin) / (range.endMin - range.startMin)) * 100,
      )
      nextBlock = ranged[i + 1]?.block ?? null
      return { currentBlock, nextBlock, progressPct }
    }
  }

  // Not currently inside a slot — find the next upcoming block today
  const upcoming = ranged.find((item) => item.range.startMin > nowMinutes)
  nextBlock = upcoming?.block ?? null
  return { currentBlock: null, nextBlock, progressPct: 0 }
}
