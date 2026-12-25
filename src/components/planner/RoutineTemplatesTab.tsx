import { useState } from 'react'
import { Check, Plus, Trash2 } from 'lucide-react'
import type {
  RoutineTemplate,
  RoutineTemplateId,
} from '../../services/workspaceMetaStorage'
import type { RoutineBlock } from '../../types/planner'

interface RoutineTemplatesTabProps {
  templates: Record<RoutineTemplateId, RoutineTemplate>
  onUpdateTemplate: (template: RoutineTemplate) => void
  onApplyTemplateToDate: (template: RoutineTemplate) => void
  selectedDateLabel: string
}

export function RoutineTemplatesTab({
  templates,
  onUpdateTemplate,
  onApplyTemplateToDate,
  selectedDateLabel,
}: RoutineTemplatesTabProps) {
  const [activeId, setActiveId] = useState<RoutineTemplateId>('college')
  const [newTime, setNewTime] = useState('')
  const [newTitle, setNewTitle] = useState('')
  const [newDesc, setNewDesc] = useState('')

  const activeTemplate = templates[activeId]

  const updateBlock = (
    blockId: string,
    patch: Partial<Pick<RoutineBlock, 'timeLabel' | 'title' | 'description'>>,
  ) => {
    onUpdateTemplate({
      ...activeTemplate,
      blocks: activeTemplate.blocks.map((b) =>
        b.id === blockId ? { ...b, ...patch } : b,
      ),
    })
  }

  const removeBlock = (blockId: string) => {
    onUpdateTemplate({
      ...activeTemplate,
      blocks: activeTemplate.blocks.filter((b) => b.id !== blockId),
    })
  }

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault()
    if (!newTime.trim() || !newTitle.trim()) return
    const block: RoutineBlock = {
      id: `${activeId}-${Date.now()}`,
      timeLabel: newTime.trim(),
      title: newTitle.trim(),
      description: newDesc.trim() || 'Scheduled routine block.',
      completed: false,
    }
    onUpdateTemplate({
      ...activeTemplate,
      blocks: [...activeTemplate.blocks, block],
    })
    setNewTime('')
    setNewTitle('')
    setNewDesc('')
  }

  return (
    <div className="space-y-6">
      {/* Template Picker Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        {(['college', 'weekend', 'exam'] as RoutineTemplateId[]).map((id) => {
          const tpl = templates[id]
          const isSelected = id === activeId
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveId(id)}
              className={`rounded-xl border p-5 text-left transition-colors ${
                isSelected
                  ? 'border-emerald-500/50 bg-[#141b26]'
                  : 'border-[#1e2634] bg-[#11161f] hover:border-[#2c384b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-100">
                  {tpl.name}
                </h3>
                {isSelected && (
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                )}
              </div>
              <p className="mt-1 text-xs text-slate-400">{tpl.description}</p>
              <p className="mt-3 text-[11px] font-medium text-slate-300">
                {tpl.blocks.length} time blocks
              </p>
            </button>
          )
        })}
      </div>

      {/* Template Editor */}
      <section className="space-y-4 rounded-xl border border-[#1e2634] bg-[#11161f] p-6">
        <div className="flex flex-col gap-3 border-b border-[#1e2634] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              {activeTemplate.name} Blocks
            </h2>
            <p className="text-xs text-slate-400">
              Edit blocks once and apply them to any day in one click.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onApplyTemplateToDate(activeTemplate)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
          >
            <Check className="h-3.5 w-3.5" />
            Apply to {selectedDateLabel}
          </button>
        </div>

        <ul className="space-y-2.5">
          {activeTemplate.blocks.map((block) => (
            <li
              key={block.id}
              className="grid gap-2.5 rounded-lg border border-[#1e2634] bg-[#0d1118] p-3 sm:grid-cols-12 sm:items-center"
            >
              <input
                type="text"
                value={block.timeLabel}
                onChange={(e) =>
                  updateBlock(block.id, { timeLabel: e.target.value })
                }
                aria-label="Block time slot"
                className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs font-medium text-emerald-300 focus:border-emerald-500/50 focus:outline-none sm:col-span-3"
              />
              <input
                type="text"
                value={block.title}
                onChange={(e) =>
                  updateBlock(block.id, { title: e.target.value })
                }
                aria-label="Block title"
                className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs font-semibold text-slate-100 focus:border-emerald-500/50 focus:outline-none sm:col-span-4"
              />
              <input
                type="text"
                value={block.description}
                onChange={(e) =>
                  updateBlock(block.id, { description: e.target.value })
                }
                aria-label="Block description"
                className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-300 focus:border-emerald-500/50 focus:outline-none sm:col-span-4"
              />
              <div className="flex justify-end sm:col-span-1">
                <button
                  type="button"
                  onClick={() => removeBlock(block.id)}
                  aria-label={`Remove ${block.title}`}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-500/15 hover:text-red-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </li>
          ))}
        </ul>

        <form
          onSubmit={handleAddBlock}
          className="grid gap-2.5 rounded-lg border border-dashed border-[#263042] bg-[#0d1118] p-3 sm:grid-cols-12"
        >
          <input
            type="text"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            placeholder="e.g. 4:30 PM – 5:30 PM"
            className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none sm:col-span-3"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="New block title"
            className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none sm:col-span-4"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Short description (optional)"
            className="rounded-md border border-[#263042] bg-[#11161f] px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none sm:col-span-3"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 rounded-md bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-500/30 hover:bg-emerald-500/25 sm:col-span-2"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Block
          </button>
        </form>
      </section>
    </div>
  )
}
