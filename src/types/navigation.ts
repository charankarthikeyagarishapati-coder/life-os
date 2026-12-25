import type { LucideIcon } from 'lucide-react'

export type ViewId =
  | 'overview'
  | 'money-manager'
  | 'academic-tutor'
  | 'day-planner'
  | 'self-productivity'
  | 'studio'

export type AccentTone = 'emerald' | 'cyan'

export interface NavItem {
  id: ViewId
  label: string
  shortLabel: string
  icon: LucideIcon
  accent: AccentTone
  eyebrow: string
  title: string
  description: string
  placeholderTitle: string
  placeholderDescription: string
  plannedModules: string[]
}
