import { useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bot,
  Check,
  CheckCheck,
  Loader2,
  RotateCcw,
  Send,
  User,
  X,
} from 'lucide-react'
import { AiCopilotOrb } from '../three/AiCopilotOrb'
import { formatINR } from '../../data/moneyConstants'
import { isMoneyGeminiConfigured } from '../../services/moneyChatService'
import type {
  BudgetStatusItem,
  CategoryBudgets,
  MerchantRules,
  MoneyCopilotMessage,
  ProposedAction,
  Transaction,
} from '../../types/money'

interface MoneyCopilotDrawerProps {
  open: boolean
  messages: MoneyCopilotMessage[]
  isSending: boolean
  budgetAlerts: BudgetStatusItem[]
  transactions: Transaction[]
  merchantRules: MerchantRules
  categoryBudgets: CategoryBudgets
  onClose: () => void
  onSendMessage: (text: string) => Promise<void>
  onApplyAction: (messageId: string, action: ProposedAction) => void
  onApplyAllActions: (messageId: string, actions: ProposedAction[]) => void
  onDismissAction: (messageId: string, actionId: string) => void
  onReviewCategory: (category: string) => void
}

const QUICK_CHIPS = [
  'Audit Miscellaneous',
  'Check Budget Status',
  'Add a Shop Rule',
  'Monthly Spend Insights',
  'Check Udhaar Summary',
]

function ActionPreviewCard({
  action,
  isApplied,
  isDismissed,
  transactions,
  merchantRules,
  categoryBudgets,
  onApply,
  onDismiss,
}: {
  action: ProposedAction
  isApplied: boolean
  isDismissed: boolean
  transactions: Transaction[]
  merchantRules: MerchantRules
  categoryBudgets: CategoryBudgets
  onApply: () => void
  onDismiss: () => void
}) {
  if (isDismissed) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2 text-[11px] font-medium text-slate-400">
        Dismissed suggestion
      </div>
    )
  }

  const txMap = new Map(transactions.map((t) => [t.id, t]))

  const titleLabel =
    action.type === 'reclassify_transactions'
      ? `Reclassify ${action.updates.length} transaction${
          action.updates.length === 1 ? '' : 's'
        }`
      : action.type === 'save_merchant_rule'
        ? 'Save Shop Rule'
        : action.type === 'add_transaction'
          ? `Add ${action.entries.length} Expense${
              action.entries.length === 1 ? '' : 's'
            }`
          : action.type === 'add_udhaar'
            ? action.entry.udhaarType === 'borrowed'
              ? 'Log Borrowed Udhaar'
              : 'Log Lent Udhaar'
            : action.type === 'create_custom_category'
              ? 'Create Custom Category'
              : 'Update Monthly Budget'

  const headerTone =
    action.type === 'add_udhaar'
      ? action.entry.udhaarType === 'borrowed'
        ? 'border-red-400/45 bg-red-500/15 text-red-200'
        : 'border-green-400/45 bg-green-500/15 text-green-200'
      : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200'

  return (
    <div
      className={`space-y-2.5 rounded-xl border p-3 text-xs ${
        isApplied
          ? 'border-emerald-400/50 bg-emerald-950/25'
          : 'border-slate-600 bg-slate-950'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
            isApplied
              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
              : headerTone
          }`}
        >
          {isApplied ? 'Applied' : titleLabel}
        </span>
      </div>

      <p className="text-[11px] leading-snug text-slate-300">{action.reason}</p>

      {/* Before -> After Details */}
      <div className="space-y-1.5 rounded-lg border border-slate-800 bg-slate-900/90 p-2.5 text-[11px]">
        {action.type === 'reclassify_transactions' &&
          action.updates.map((upd) => {
            const tx = txMap.get(upd.transactionId)
            return (
              <div
                key={upd.transactionId}
                className="flex flex-wrap items-center gap-1.5 text-slate-100"
              >
                <span className="font-semibold">
                  {tx ? `${tx.description} (${formatINR(tx.amount)})` : upd.transactionId}:
                </span>
                <span className="text-slate-400 line-through">
                  {tx?.category ?? 'Current'}
                </span>
                <ArrowRight className="h-3 w-3 text-cyan-400" />
                <span className="font-bold text-emerald-300">{upd.category}</span>
                {upd.notes && (
                  <span className="text-slate-300">({upd.notes})</span>
                )}
              </div>
            )
          })}

        {action.type === 'save_merchant_rule' && (
          <div className="space-y-1 text-slate-100">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-semibold capitalize">{action.merchantKey}</span>
              <ArrowRight className="h-3 w-3 text-cyan-400" />
              {merchantRules[action.merchantKey] && (
                <span className="text-slate-400 line-through">
                  {merchantRules[action.merchantKey]}
                </span>
              )}
              <span className="font-bold text-emerald-300">{action.category}</span>
            </div>
            <p className="text-[10px] text-cyan-200">
              {action.applyRetroactively
                ? 'Will also recategorize matching past transactions'
                : 'Applies to future transactions only'}
            </p>
          </div>
        )}

        {action.type === 'add_transaction' &&
          action.entries.map((entry, idx) => (
            <div
              key={`${entry.description}-${idx}`}
              className="flex items-center justify-between gap-2 text-slate-100"
            >
              <span className="truncate font-semibold">
                {entry.description}{' '}
                <span className="font-normal text-cyan-200">
                  ({entry.category})
                </span>
              </span>
              <span className="shrink-0 font-bold text-white tabular-nums">
                {formatINR(entry.amount)}
              </span>
            </div>
          ))}

        {action.type === 'add_udhaar' && (
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-slate-100">
              {action.entry.udhaarType === 'borrowed'
                ? `Borrowed from ${action.entry.person}`
                : `Lent to ${action.entry.person}`}
              {action.entry.notes ? ` · ${action.entry.notes}` : ''}
            </span>
            <span
              className={`shrink-0 font-bold tabular-nums ${
                action.entry.udhaarType === 'borrowed'
                  ? 'text-red-400'
                  : 'text-green-400'
              }`}
            >
              {action.entry.udhaarType === 'borrowed' ? '−' : '+'}
              {formatINR(action.entry.amount)}
            </span>
          </div>
        )}

        {action.type === 'create_custom_category' && (
          <div className="flex items-center gap-1.5 text-slate-100">
            <span className="text-slate-300">New category:</span>
            <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-200">
              {action.name}
            </span>
          </div>
        )}

        {action.type === 'set_category_budget' && (
          <div className="flex flex-wrap items-center gap-1.5 text-slate-100">
            <span className="font-semibold">{action.category} cap:</span>
            <span className="text-slate-400 line-through">
              {categoryBudgets[action.category]
                ? formatINR(categoryBudgets[action.category])
                : 'No cap'}
            </span>
            <ArrowRight className="h-3 w-3 text-cyan-400" />
            <span className="font-bold text-emerald-300">
              {action.limit && action.limit > 0
                ? `${formatINR(action.limit)} / mo`
                : 'Removed'}
            </span>
          </div>
        )}
      </div>

      {!isApplied && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onApply}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-400 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-300"
          >
            <Check className="h-3.5 w-3.5" />
            Apply
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="inline-flex items-center justify-center rounded-lg border border-slate-600 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  )
}

export function MoneyCopilotDrawer({
  open,
  messages,
  isSending,
  budgetAlerts,
  transactions,
  merchantRules,
  categoryBudgets,
  onClose,
  onSendMessage,
  onApplyAction,
  onApplyAllActions,
  onDismissAction,
  onReviewCategory,
}: MoneyCopilotDrawerProps) {
  const [input, setInput] = useState('')
  const endRef = useRef<HTMLDivElement>(null)
  const liveAI = isMoneyGeminiConfigured()

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    }
  }, [messages.length, isSending, open])

  if (!open) return null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const clean = input.trim()
    if (!clean || isSending) return
    setInput('')
    await onSendMessage(clean)
  }

  const panelBody = (
    <div className="flex h-full flex-col overflow-hidden bg-[#11161f]">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#1e2634] bg-[#0d1118] px-4 py-3.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <AiCopilotOrb
            state={
              isSending
                ? 'loading'
                : budgetAlerts.length > 0
                  ? 'alert'
                  : 'idle'
            }
            size={34}
          />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-slate-100">
              Money AI Copilot
            </h2>
            <p className="truncate text-[11px] text-slate-400">
              {isSending
                ? 'Analyzing...'
                : budgetAlerts.length > 0
                  ? `${budgetAlerts.length} budget alert${budgetAlerts.length === 1 ? '' : 's'}`
                  : liveAI
                    ? 'Gemini live'
                    : 'Local fallback'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI assistant"
          className="rounded-lg p-1.5 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Pinned Overspending Alert Summary Card */}
      {budgetAlerts.length > 0 && (
        <div className="space-y-2 border-b border-amber-500/30 bg-amber-950/25 px-4 py-3">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
            <span>
              {budgetAlerts.length} Budget Alert{budgetAlerts.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="space-y-2">
            {budgetAlerts.slice(0, 3).map((alert) => (
              <div
                key={alert.category}
                className="space-y-1.5 rounded-lg border border-slate-700/80 bg-slate-950/90 p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-white">{alert.category}</span>
                  <span
                    className={`font-bold tabular-nums ${
                      alert.level === 'exceeded'
                        ? 'text-red-300'
                        : 'text-amber-200'
                    }`}
                  >
                    {Math.round(alert.percent)}% used
                  </span>
                </div>
                <p className="text-slate-300 tabular-nums">
                  {alert.remaining < 0
                    ? `${formatINR(Math.abs(alert.remaining))} over cap`
                    : `${formatINR(alert.remaining)} left (~${formatINR(alert.dailyAllowance)}/day)`}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => onReviewCategory(alert.category)}
                    className="rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    Review {alert.category} Spends
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void onSendMessage(
                        `Help me adjust my ${alert.category} monthly budget limit`,
                      )
                    }
                    className="rounded-md border border-slate-600 bg-slate-900 px-2 py-0.5 text-[10px] font-bold text-slate-200 hover:border-slate-400"
                  >
                    Adjust Limit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 space-y-3 overflow-y-auto bg-slate-950/40 p-4">
        {messages.map((msg) => {
          const isUser = msg.role === 'user'
          const appliedSet = new Set(msg.appliedActionIds ?? [])
          const dismissedSet = new Set(msg.dismissedActionIds ?? [])
          const pendingActions = (msg.proposedActions ?? []).filter(
            (a) => !appliedSet.has(a.id) && !dismissedSet.has(a.id),
          )

          return (
            <div
              key={msg.id}
              className={`space-y-2 ${isUser ? 'flex flex-col items-end' : ''}`}
            >
              <div
                className={`flex items-start gap-2 ${
                  isUser ? 'justify-end' : 'justify-start'
                }`}
              >
                {!isUser && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-cyan-400/40 bg-cyan-500/20 text-cyan-200">
                    <Bot className="h-3.5 w-3.5" />
                  </span>
                )}
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line sm:text-[13px] ${
                    isUser
                      ? 'border border-cyan-400/50 bg-cyan-500/20 text-white'
                      : 'border border-slate-700 bg-slate-900 text-slate-100'
                  }`}
                >
                  {msg.content}
                  {msg.retryPrompt && !isSending && (
                    <button
                      type="button"
                      onClick={() => void onSendMessage(msg.retryPrompt!)}
                      className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#263042] bg-[#0d1118] px-2 py-1 text-[11px] font-medium text-emerald-300 hover:border-emerald-500/40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Retry with Live AI
                    </button>
                  )}
                </div>
                {isUser && (
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-600 bg-slate-800 text-slate-100">
                    <User className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>

              {msg.proposedActions && msg.proposedActions.length > 0 && (
                <div className="space-y-2 pl-9">
                  {pendingActions.length >= 2 && (
                    <button
                      type="button"
                      onClick={() => onApplyAllActions(msg.id, pendingActions)}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-400/60 bg-emerald-500/20 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/30"
                    >
                      <CheckCheck className="h-3.5 w-3.5" />
                      Apply All ({pendingActions.length})
                    </button>
                  )}

                  {msg.proposedActions.map((action) => (
                    <ActionPreviewCard
                      key={action.id}
                      action={action}
                      isApplied={appliedSet.has(action.id)}
                      isDismissed={dismissedSet.has(action.id)}
                      transactions={transactions}
                      merchantRules={merchantRules}
                      categoryBudgets={categoryBudgets}
                      onApply={() => onApplyAction(msg.id, action)}
                      onDismiss={() => onDismissAction(msg.id, action.id)}
                    />
                  ))}
                </div>
              )}
            </div>
          )
        })}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
            <span>Analyzing transactions &amp; budgets...</span>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* Quick Chips + Input Bar */}
      <div className="space-y-2.5 border-t border-slate-800 bg-slate-900 p-3">
        <div className="flex flex-wrap gap-1.5">
          {QUICK_CHIPS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={isSending}
              onClick={() => void onSendMessage(chip)}
              className="rounded-full border border-slate-600 bg-slate-950 px-2.5 py-1 text-[11px] font-semibold text-slate-100 transition-colors hover:border-cyan-400/60 hover:text-cyan-200 disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask e.g. 'Audit Misc' or 'Set food cap to 2000'..."
            aria-label="Message Money AI Copilot"
            className="flex-1 rounded-xl border border-slate-600 bg-slate-950 px-3 py-2 text-xs text-white placeholder:text-slate-400 focus:border-cyan-400 focus:outline-none focus:ring-2 focus:ring-cyan-400/25 sm:text-sm"
          />
          <button
            type="submit"
            disabled={!input.trim() || isSending}
            aria-label="Send message"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-cyan-400 text-slate-950 hover:bg-cyan-300 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop docked right-side split pane (1px border, no floating overlap) */}
      <aside
        aria-label="Money AI Copilot panel"
        className="hidden xl:flex w-[360px] shrink-0 sticky top-6 h-[calc(100dvh-3.5rem)] flex-col overflow-hidden rounded-xl border border-[#1e2634] bg-[#11161f]"
      >
        {panelBody}
      </aside>

      {/* Mobile / Tablet slide-up sheet */}
      <div className="fixed inset-0 z-50 flex flex-col justify-end bg-black/65 xl:hidden">
        <div className="h-[82dvh] w-full overflow-hidden rounded-t-2xl border-t border-[#263042] bg-[#11161f]">
          {panelBody}
        </div>
      </div>
    </>
  )
}
