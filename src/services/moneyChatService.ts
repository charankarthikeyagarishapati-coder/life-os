import {
  formatINR,
  getAllExpenseCategories,
  getCurrentMonthISO,
  getMonthDaysInfo,
  getTodayISO,
} from '../data/moneyConstants'
import { getSupabaseAuthHeader } from '../lib/authHeaders'
import type {
  CategoryBudgets,
  CategoryFilter,
  MerchantRules,
  MoneyCopilotMessage,
  ProposedAction,
  Transaction,
  UdhaarBalance,
} from '../types/money'
import { computeMoneyStats } from '../utils/moneyCalculations'
import { normalizeMerchantKey } from './moneyParser'

export const PRIMARY_GEMINI_MODEL = 'gemini-3.8-flash'
export const FALLBACK_GEMINI_MODEL = 'gemini-3.5-flash-lite'
export const REQUEST_TIMEOUT_MS = 45_000
export const MAX_CONTEXT_TRANSACTIONS = 15

function getGeminiApiKey(): string {
  if (!import.meta.env.DEV) return ''
  return String(import.meta.env.VITE_GEMINI_API_KEY ?? '').trim()
}

function getGeminiModelName(): string {
  const configured = String(import.meta.env.VITE_GEMINI_MODEL ?? '').trim()
  return configured || PRIMARY_GEMINI_MODEL
}

export function isMoneyGeminiConfigured(): boolean {
  if (import.meta.env.PROD) return true
  const key = getGeminiApiKey()
  return Boolean(key && key !== 'your_key_here')
}

export function buildMoneyGenerationConfig(includeThinkingLow = true) {
  return {
    responseMimeType: 'application/json',
    temperature: 0.2,
    maxOutputTokens: 1024,
    ...(includeThinkingLow ? { thinkingConfig: { thinkingLevel: 'LOW' } } : {}),
  }
}

function makeId(prefix = 'act'): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export interface MoneyChatContextSnapshot {
  transactions: Transaction[]
  merchantRules: MerchantRules
  customCategories: string[]
  categoryBudgets: CategoryBudgets
  udhaarBalances: UdhaarBalance[]
  activeMonth?: string
  activeCategoryFilter?: CategoryFilter
}

export interface MoneyChatReply {
  reply: string
  proposedActions: ProposedAction[]
  usedLiveAI: boolean
  retryPrompt?: string
}

interface RawProposedAction {
  type?: string
  reason?: string
  updates?: Array<{ transactionId?: string; category?: string; notes?: string }>
  merchantKey?: string
  category?: string
  applyRetroactively?: boolean
  entries?: Array<{
    amount?: number
    description?: string
    category?: string
    notes?: string
    date?: string
    time?: string
  }>
  entry?: {
    udhaarType?: string
    person?: string
    amount?: number
    notes?: string
    date?: string
  }
  name?: string
  limit?: number | null
}

function normalizeProposedActions(
  rawActions: unknown,
  validTxIds: Set<string>,
): ProposedAction[] {
  if (!Array.isArray(rawActions)) return []
  const result: ProposedAction[] = []

  for (const item of rawActions) {
    if (!item || typeof item !== 'object') continue
    const raw = item as RawProposedAction
    const reason =
      typeof raw.reason === 'string' && raw.reason.trim()
        ? raw.reason.trim()
        : 'Suggested update'

    if (raw.type === 'reclassify_transactions') {
      const updates = (raw.updates ?? [])
        .filter(
          (u) =>
            u &&
            typeof u.transactionId === 'string' &&
            validTxIds.has(u.transactionId) &&
            typeof u.category === 'string' &&
            u.category.trim().length > 0,
        )
        .map((u) => ({
          transactionId: String(u.transactionId),
          category: String(u.category).trim(),
          notes: typeof u.notes === 'string' ? u.notes.trim() : undefined,
        }))
      if (updates.length > 0) {
        result.push({ id: makeId('act'), type: raw.type, reason, updates })
      }
      continue
    }

    if (raw.type === 'save_merchant_rule') {
      const merchantKey = normalizeMerchantKey(raw.merchantKey ?? '')
      const category = (raw.category ?? '').trim()
      if (merchantKey && category) {
        result.push({
          id: makeId('act'),
          type: raw.type,
          reason,
          merchantKey,
          category,
          applyRetroactively: Boolean(raw.applyRetroactively ?? true),
        })
      }
      continue
    }

    if (raw.type === 'add_transaction') {
      const entries = (raw.entries ?? [])
        .filter(
          (e) =>
            e &&
            typeof e.amount === 'number' &&
            Number.isFinite(e.amount) &&
            e.amount > 0 &&
            typeof e.description === 'string' &&
            e.description.trim().length > 0 &&
            typeof e.category === 'string' &&
            e.category.trim().length > 0,
        )
        .map((e) => ({
          amount: Math.round(Number(e.amount) * 100) / 100,
          description: String(e.description).trim(),
          category: String(e.category).trim(),
          notes: typeof e.notes === 'string' ? e.notes.trim() : undefined,
          date: typeof e.date === 'string' && e.date.trim() ? e.date.trim() : undefined,
          time: typeof e.time === 'string' && e.time.trim() ? e.time.trim() : undefined,
        }))
      if (entries.length > 0) {
        result.push({ id: makeId('act'), type: raw.type, reason, entries })
      }
      continue
    }

    if (raw.type === 'add_udhaar') {
      const e = raw.entry
      if (
        e &&
        (e.udhaarType === 'borrowed' || e.udhaarType === 'lent') &&
        typeof e.person === 'string' &&
        e.person.trim().length > 0 &&
        typeof e.amount === 'number' &&
        Number.isFinite(e.amount) &&
        e.amount > 0
      ) {
        result.push({
          id: makeId('act'),
          type: raw.type,
          reason,
          entry: {
            udhaarType: e.udhaarType,
            person: e.person.trim(),
            amount: Math.round(e.amount * 100) / 100,
            notes: typeof e.notes === 'string' ? e.notes.trim() : undefined,
            date: typeof e.date === 'string' && e.date.trim() ? e.date.trim() : undefined,
          },
        })
      }
      continue
    }

    if (raw.type === 'create_custom_category') {
      const name = (raw.name ?? '').trim()
      if (name) {
        result.push({ id: makeId('act'), type: raw.type, reason, name })
      }
      continue
    }

    if (raw.type === 'set_category_budget') {
      const category = (raw.category ?? '').trim()
      if (category) {
        const limitNum =
          raw.limit === null || raw.limit === undefined || Number(raw.limit) <= 0
            ? null
            : Math.round(Number(raw.limit))
        result.push({
          id: makeId('act'),
          type: raw.type,
          reason,
          category,
          limit: limitNum,
        })
      }
    }
  }

  return result
}

function buildCompactContextPayload(snapshot: MoneyChatContextSnapshot): string {
  const month = snapshot.activeMonth ?? getCurrentMonthISO()
  const { daysInMonth, currentDay, daysRemaining } = getMonthDaysInfo(month)
  const stats = computeMoneyStats(
    snapshot.transactions,
    snapshot.categoryBudgets,
    month,
  )
  const categories = getAllExpenseCategories(snapshot.customCategories)

  const sortedNewest = [...snapshot.transactions].sort((a, b) =>
    `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`),
  )

  const picked = new Map<string, Transaction>()
  const addUpToLimit = (items: Transaction[]) => {
    for (const tx of items) {
      if (picked.size >= MAX_CONTEXT_TRANSACTIONS) return
      if (!picked.has(tx.id)) picked.set(tx.id, tx)
    }
  }

  const filter = snapshot.activeCategoryFilter
  if (filter && filter !== 'All') {
    addUpToLimit(
      sortedNewest.filter((t) => {
        if (filter === 'Borrowed') return t.type === 'borrowed'
        if (filter === 'Lent') return t.type === 'lent'
        return t.type === 'expense' && t.category === filter
      }),
    )
  }

  addUpToLimit(
    sortedNewest.filter(
      (t) => t.type === 'expense' && t.category === 'Miscellaneous',
    ),
  )
  addUpToLimit(sortedNewest)

  // Compact 15-row sample: { id, date, desc (<=45 chars), amt, cat }
  const sampleTransactions = Array.from(picked.values()).map((t) => ({
    id: t.id,
    date: t.date,
    desc: t.description.slice(0, 45),
    amt: t.amount,
    cat: t.type === 'borrowed' ? 'Borrowed' : t.type === 'lent' ? 'Lent' : t.category,
  }))

  return JSON.stringify({
    today: getTodayISO(),
    month,
    dayOfMonth: currentDay,
    daysInMonth,
    daysRemaining,
    verifiedStats: {
      selectedMonthTotalSpendINR: stats.spentThisMonth,
      allTimeTotalSpendINR: stats.spentAllTime,
      expenseCountThisMonth: stats.expenseCountThisMonth,
      perCategoryTotalsINR: stats.categoryTotalsThisMonth,
      totalBudgetLimitINR: stats.totalBudgetLimit,
      spentInBudgetedCategoriesINR: stats.spentInBudgetedCategories,
      remainingBudgetINR: stats.remainingBudget,
      unbudgetedSpendINR: stats.unbudgetedSpend,
      top5LargestExpenses: stats.top5LargestExpenses,
      netUdhaarINR: stats.netUdhaar,
      totalBorrowedUnsettledINR: stats.totalBorrowedUnsettled,
      totalLentUnsettledINR: stats.totalLentUnsettled,
    },
    budgets: stats.budgetItems.map((b) => ({
      cat: b.category,
      spent: b.spent,
      limit: b.limit,
      pct: Math.round(b.percent),
      rem: b.remaining,
      status: b.level,
    })),
    availableCategories: categories,
    savedMerchantRules: snapshot.merchantRules,
    sampleTransactions,
  })
}

const SYSTEM_INSTRUCTION = `You are "Money AI Copilot" inside LifeOS.
CRITICAL MATH RULE: NEVER recalculate sums manually. ALWAYS quote the exact pre-computed numbers inside LIVE_CONTEXT_JSON.verifiedStats (selectedMonthTotalSpendINR, allTimeTotalSpendINR, perCategoryTotalsINR, remainingBudgetINR, unbudgetedSpendINR, top5LargestExpenses, netUdhaarINR).
Always format currency with ₹ and keep replies concise.

LIFEOS AUTO-CLASSIFICATION RULES:
1. Saved merchantRules (longest normalized key wins).
2. Keywords: Fuel & Travel (fuel/petrol/diesel/auto/cab/uber/ola/rapido/metro/bus/train/bike/ticket); Stationery & Books (pen/book/notebook/xerox/print/paper/record); Food & Snacks (tiffin/idli/dosa/breakfast/lunch/dinner/manchuria/biryani/chai/coffee/ice cream/samosa/canteen/swiggy/zomato); Sports & Leisure (gym/badminton/cricket/football/turf/movie/cinema/pvr/netflix/spotify).
3. Fallback: Miscellaneous. Udhaar (borrowed/lent) & credits are ALWAYS excluded from expense totals and budgets.

OUTPUT FORMAT (valid JSON only, no markdown fences):
{
  "reply": "Concise answer quoting verifiedStats numbers with ₹.",
  "proposedActions": [
    // Optional array. Each item: { "type": "...", "reason": "...", ... }
    // reclassify_transactions: { updates: [{ transactionId, category, notes? }] }
    // save_merchant_rule: { merchantKey, category, applyRetroactively: boolean }
    // add_transaction: { entries: [{ amount, description, category, notes? }] }
    // add_udhaar: { entry: { udhaarType: "borrowed"|"lent", person, amount, notes? } }
    // create_custom_category: { name }
    // set_category_budget: { category, limit: number | null }
  ]
}`

function stripJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

function buildVerifiedLocalReply(
  userMessage: string,
  snapshot: MoneyChatContextSnapshot,
): MoneyChatReply {
  const lower = userMessage.toLowerCase().trim()
  const month = snapshot.activeMonth ?? getCurrentMonthISO()
  const { currentDay, daysInMonth } = getMonthDaysInfo(month)
  const stats = computeMoneyStats(
    snapshot.transactions,
    snapshot.categoryBudgets,
    month,
  )
  const categories = getAllExpenseCategories(snapshot.customCategories)

  // 1. Audit Miscellaneous
  if (lower.includes('misc') || lower.includes('audit')) {
    const miscTxs = snapshot.transactions.filter(
      (t) => t.type === 'expense' && t.category === 'Miscellaneous',
    )
    if (miscTxs.length === 0) {
      return {
        reply: 'Zero transactions are currently in Miscellaneous.',
        proposedActions: [],
        usedLiveAI: false,
      }
    }
    return {
      reply: `Found ${miscTxs.length} Miscellaneous expense(s) totaling ${formatINR(
        stats.categoryTotalsThisMonth.Miscellaneous ?? 0,
      )} this month: ${miscTxs
        .slice(0, 5)
        .map((t) => `${t.description} (${formatINR(t.amount)})`)
        .join(', ')}.`,
      proposedActions: [],
      usedLiveAI: false,
    }
  }

  // 2. Budget status / set budget
  if (lower.includes('budget') || lower.includes('limit') || lower.includes('cap')) {
    const setMatch =
      /(?:set|change|update|make)\s+([a-zA-Z\s&]+?)\s+(?:budget|limit|cap)\s+(?:to|at)?\s*(?:₹|rs\.?)?\s*(\d[\d,]*)/i.exec(
        userMessage,
      )
    if (setMatch) {
      const rawCat = setMatch[1].trim()
      const amt = Number(setMatch[2].replace(/,/g, ''))
      const matchedCat =
        categories.find((c) => c.toLowerCase() === rawCat.toLowerCase()) ??
        categories.find((c) => c.toLowerCase().includes(rawCat.toLowerCase())) ??
        rawCat
      return {
        reply: `Ready to set ${matchedCat} monthly cap to ${formatINR(amt)}.`,
        proposedActions: [
          {
            id: makeId('act'),
            type: 'set_category_budget',
            reason: `Update monthly cap for ${matchedCat}.`,
            category: matchedCat,
            limit: amt,
          },
        ],
        usedLiveAI: false,
      }
    }

    const lines = stats.budgetItems.map(
      (b) =>
        `• ${b.category}: ${formatINR(b.spent)} / ${formatINR(b.limit)} (${Math.round(b.percent)}%)`,
    )
    return {
      reply:
        lines.length > 0
          ? `Budgets (${month}, Day ${currentDay}/${daysInMonth}):\n${lines.join(
              '\n',
            )}\nRemaining budgeted: ${formatINR(stats.remainingBudget)}${
              stats.unbudgetedSpend > 0
                ? ` · Unbudgeted spend: ${formatINR(stats.unbudgetedSpend)}`
                : ''
            }`
          : 'No active monthly category budgets set yet.',
      proposedActions: [],
      usedLiveAI: false,
    }
  }

  // 3. Udhaar summary
  if (
    lower.includes('udhaar') ||
    lower.includes('borrow') ||
    lower.includes('lent') ||
    lower.includes('owe')
  ) {
    return {
      reply: `Udhaar totals (excluded from expenses):\n• Borrowed (I owe): ${formatINR(
        stats.totalBorrowedUnsettled,
      )}\n• Lent (owed to me): ${formatINR(
        stats.totalLentUnsettled,
      )}\n• Net position: ${
        stats.netUdhaar > 0 ? '+' : stats.netUdhaar < 0 ? '−' : ''
      }${formatINR(stats.netUdhaar)}`,
      proposedActions: [],
      usedLiveAI: false,
    }
  }

  // 4. Default exact stats summary (answers "what are my total expenses?" instantly!)
  const catLines = Object.entries(stats.categoryTotalsThisMonth)
    .sort((a, b) => b[1] - a[1])
    .map(([cat, amt]) => `• ${cat}: ${formatINR(amt)}`)
  const topLine = stats.top5LargestExpenses[0]
    ? `\nLargest expense: ${stats.top5LargestExpenses[0].desc} (${formatINR(
        stats.top5LargestExpenses[0].amount,
      )})`
    : ''

  return {
    reply: `Verified totals for ${month}:\n• Spent This Month: ${formatINR(
      stats.spentThisMonth,
    )} (${stats.expenseCountThisMonth} expenses)\n• All-Time Spend: ${formatINR(
      stats.spentAllTime,
    )}\n• Remaining Budget: ${formatINR(stats.remainingBudget)}${
      stats.unbudgetedSpend > 0
        ? ` (Unbudgeted: ${formatINR(stats.unbudgetedSpend)})`
        : ''
    }\n${catLines.join('\n')}${topLine}`,
    proposedActions: [],
    usedLiveAI: false,
  }
}

async function callSingleGeminiModel(
  model: string,
  payload: {
    systemInstruction: { parts: Array<{ text: string }> }
    contents: Array<{ role: string; parts: Array<{ text: string }> }>
    generationConfig: Record<string, unknown>
  },
  signal: AbortSignal,
): Promise<Response> {
  if (import.meta.env.PROD) {
    const authHeaders = await getSupabaseAuthHeader()
    return fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...authHeaders },
      body: JSON.stringify({ model, ...payload }),
      signal,
    })
  }
  const apiKey = getGeminiApiKey()
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model,
  )}:generateContent`
  return fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
    signal,
  })
}

export async function sendMoneyCopilotMessage(
  userMessage: string,
  history: MoneyCopilotMessage[],
  snapshot: MoneyChatContextSnapshot,
): Promise<MoneyChatReply> {
  if (!isMoneyGeminiConfigured()) {
    await new Promise((resolve) => setTimeout(resolve, 120))
    return buildVerifiedLocalReply(userMessage, snapshot)
  }

  const primaryModel = getGeminiModelName()
  const recentHistory = history
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'User' : 'Copilot'}: ${m.content.slice(0, 180)}`)
    .join('\n')

  const contextJson = buildCompactContextPayload(snapshot)
  const prompt = `LIVE_CONTEXT_JSON:\n${contextJson}\n\nRECENT_CHAT:\n${
    recentHistory || '(new chat)'
  }\n\nUSER_MESSAGE:\n${userMessage}`

  const systemInstruction = { parts: [{ text: SYSTEM_INSTRUCTION }] }
  const contents = [{ role: 'user', parts: [{ text: prompt }] }]

  const attemptModels: Array<{ model: string; thinkingLow: boolean }> = [
    { model: primaryModel, thinkingLow: true },
  ]
  if (primaryModel !== FALLBACK_GEMINI_MODEL) {
    attemptModels.push({ model: FALLBACK_GEMINI_MODEL, thinkingLow: true })
    attemptModels.push({ model: FALLBACK_GEMINI_MODEL, thinkingLow: false })
  }

  let lastErrorMsg = 'Unable to reach Gemini API.'

  for (const attempt of attemptModels) {
    const controller = new AbortController()
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      REQUEST_TIMEOUT_MS,
    )

    try {
      const response = await callSingleGeminiModel(
        attempt.model,
        {
          systemInstruction,
          contents,
          generationConfig: buildMoneyGenerationConfig(attempt.thinkingLow),
        },
        controller.signal,
      )

      if (!response.ok) {
        const errBody = await response.text()
        console.error(
          `[Money AI Copilot] ${attempt.model} HTTP ${response.status}:`,
          errBody,
        )
        lastErrorMsg = `Gemini API error (${response.status}) on ${attempt.model}`
        // Retry fallback model on 429, 5xx, or 400 when dropping thinkingConfig on lite model
        if (
          response.status === 429 ||
          response.status >= 500 ||
          (attempt.model === FALLBACK_GEMINI_MODEL &&
            attempt.thinkingLow &&
            response.status === 400)
        ) {
          continue
        }
        break
      }

      const data = (await response.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>
      }
      const rawText = data.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? '')
        .join('')
        .trim()

      if (!rawText) {
        lastErrorMsg = 'Gemini returned an empty response.'
        continue
      }

      const cleaned = stripJsonFences(rawText)
      let parsed: { reply?: unknown; proposedActions?: unknown }
      try {
        parsed = JSON.parse(cleaned) as {
          reply?: unknown
          proposedActions?: unknown
        }
      } catch {
        return { reply: rawText, proposedActions: [], usedLiveAI: true }
      }

      const validTxIds = new Set(snapshot.transactions.map((t) => t.id))
      return {
        reply:
          typeof parsed.reply === 'string' && parsed.reply.trim()
            ? parsed.reply.trim()
            : buildVerifiedLocalReply(userMessage, snapshot).reply,
        proposedActions: normalizeProposedActions(
          parsed.proposedActions,
          validTxIds,
        ),
        usedLiveAI: true,
      }
    } catch (error) {
      const isTimeout =
        error instanceof DOMException && error.name === 'AbortError'
      console.error(`[Money AI Copilot] ${attempt.model} failed:`, error)
      lastErrorMsg = isTimeout
        ? `Request timed out on ${attempt.model} (45s).`
        : error instanceof Error
          ? error.message
          : 'Network error.'
      continue
    } finally {
      window.clearTimeout(timeoutId)
    }
  }

  // Graceful fallback with EXACT verified moneyCalculations.ts figures + Retry button
  const verified = buildVerifiedLocalReply(userMessage, snapshot)
  return {
    reply: `${lastErrorMsg}\n\n${verified.reply}`,
    proposedActions: verified.proposedActions,
    usedLiveAI: false,
    retryPrompt: userMessage,
  }
}
