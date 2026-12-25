import { useEffect, useMemo, useState } from 'react'
import {
  AlertTriangle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react'
import {
  formatINR,
  getAllExpenseCategories,
  getCurrentMonthISO,
  getCurrentTime24,
  getTodayISO,
} from '../../data/moneyConstants'
import {
  previewBankCsv,
  type CsvColumnOverride,
  type CsvImportPreview,
} from '../../utils/bankCsvParser'
import {
  computeMoneyStats,
  computeSpendingBreakdown,
  deduplicateTransactions,
  findSuspiciousOutliers,
} from '../../utils/moneyCalculations'
import { applyCopilotActions } from '../../services/moneyActions'
import { sendMoneyCopilotMessage } from '../../services/moneyChatService'
import {
  generateTransactionId,
  normalizeMerchantKey,
  parseCsvOrStatement,
  parseDailyNote,
  titleCase,
} from '../../services/moneyParser'
import { moneyStorage } from '../../services/moneyStorage'
import type {
  CategoryBudgets,
  CategoryFilter,
  ExpenseCategory,
  MerchantRules,
  MoneyCopilotMessage,
  MoneyUndoSnapshot,
  ProposedAction,
  ReportMode,
  RuleSuggestion,
  SortOption,
  Transaction,
  UdhaarBalance,
} from '../../types/money'
import type { ExternalMoneyCommand } from '../../App'
import { KpiStrip } from '../ui/KpiStrip'
import { WorkspacePageHeader } from '../ui/WorkspacePageHeader'
import { CategoryPieChart } from './CategoryPieChart'
import { ClarifyMiscModal } from './ClarifyMiscModal'
import { CustomCategoriesCard } from './CustomCategoriesCard'
import { CsvPreviewModal } from './CsvPreviewModal'
import { DataHygieneModal } from './DataHygieneModal'
import { InputPanel } from './InputPanel'
import { MerchantRulesBar } from './MerchantRulesBar'
import { MoneyCopilotDrawer } from './MoneyCopilotDrawer'
import { MoneyReportsTab } from './MoneyReportsTab'
import { MonthlyBudgetsCard } from './MonthlyBudgetsCard'
import { ReportsSection } from './ReportsSection'
import { TransactionEditModal } from './TransactionEditModal'
import { TransactionsTable } from './TransactionsTable'
import { UdhaarLedger } from './UdhaarLedger'

type MoneyTab = 'transactions' | 'budgets' | 'udhaar' | 'reports'

function txTimestamp(tx: Transaction): string {
  return `${tx.date}T${tx.time || '00:00'}`
}

function shiftMonthIso(monthIso: string, delta: number): string {
  const [yStr, mStr] = monthIso.split('-')
  const year = Number(yStr)
  const month = Number(mStr)
  if (!Number.isFinite(year) || !Number.isFinite(month)) return monthIso
  const d = new Date(year, month - 1 + delta, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function makeMsgId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `msg-${crypto.randomUUID()}`
  }
  return `msg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

const WELCOME_MESSAGE: MoneyCopilotMessage = {
  id: 'copilot-welcome',
  role: 'assistant',
  content:
    'Ask me to audit Miscellaneous expenses, explain why a transaction landed in a category, adjust monthly ₹ budgets, or log split bills & Udhaar.\n\nAll suggested changes show a preview card first — click Apply to confirm.',
  timestamp: new Date().toISOString(),
}

export function MoneyManagerView({
  externalCommand,
}: {
  externalCommand?: ExternalMoneyCommand | null
} = {}) {
  const [activeTab, setActiveTab] = useState<MoneyTab>('transactions')
  const [showAddModal, setShowAddModal] = useState(false)
  const [handledCmdNonce, setHandledCmdNonce] = useState<number>(0)

  const [transactions, setTransactions] = useState<Transaction[]>(() =>
    moneyStorage.loadTransactions(),
  )
  const [merchantRules, setMerchantRules] = useState<MerchantRules>(() =>
    moneyStorage.loadMerchantRules(),
  )
  const [customCategories, setCustomCategories] = useState<string[]>(() =>
    moneyStorage.loadCustomCategories(),
  )
  const [categoryBudgets, setCategoryBudgets] = useState<CategoryBudgets>(() =>
    moneyStorage.loadCategoryBudgets(),
  )

  const [reportMode, setReportMode] = useState<ReportMode>('monthly')
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayISO())
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthISO(),
  )
  const [allMonthsMode, setAllMonthsMode] = useState(false)
  const [reportMonthOverride, setReportMonthOverride] = useState<{
    month: string
    nonce: number
  } | null>(null)
  const [activeCategoryFilter, setActiveCategoryFilter] =
    useState<CategoryFilter>('All')
  const [sortOption, setSortOption] = useState<SortOption>('newest')

  const [suggestionQueue, setSuggestionQueue] = useState<RuleSuggestion[]>([])
  const [editingTx, setEditingTx] = useState<Transaction | null>(null)

  // Docked right-side AI Copilot pane (closed by default for calm layout)
  const [copilotOpen, setCopilotOpen] = useState(false)
  const [copilotMessages, setCopilotMessages] = useState<MoneyCopilotMessage[]>([
    WELCOME_MESSAGE,
  ])
  const [copilotSending, setCopilotSending] = useState(false)

  const [alertToast, setAlertToast] = useState<string | null>(null)
  const [undoSnapshot, setUndoSnapshot] = useState<MoneyUndoSnapshot | null>(null)
  const [csvPreview, setCsvPreview] = useState<CsvImportPreview | null>(null)
  const [showHygieneModal, setShowHygieneModal] = useState(false)
  const [excludeUdhaarAndTransfers, setExcludeUdhaarAndTransfers] = useState(true)
  const [clarifyScope, setClarifyScope] = useState<Transaction[] | null>(null)

  // Handle global Ctrl+K Command Palette actions cleanly
  if (externalCommand && externalCommand.nonce !== handledCmdNonce) {
    setHandledCmdNonce(externalCommand.nonce)
    switch (externalCommand.type) {
      case 'add-expense':
      case 'upload-statement':
        setShowAddModal(true)
        break
      case 'clarify-misc':
        setClarifyScope(transactions)
        break
      case 'open-reports':
        setActiveTab('reports')
        break
      case 'ask-copilot':
        setCopilotOpen(true)
        break
      case 'switch-month':
        if (externalCommand.month) {
          setSelectedMonth(externalCommand.month)
          setAllMonthsMode(false)
          setReportMode('monthly')
          setActiveTab('transactions')
        }
        break
      case 'all-months':
        setAllMonthsMode(true)
        setActiveTab('transactions')
        break
    }
  }

  useEffect(() => {
    moneyStorage.saveTransactions(transactions)
  }, [transactions])

  useEffect(() => {
    moneyStorage.saveMerchantRules(merchantRules)
  }, [merchantRules])

  useEffect(() => {
    moneyStorage.saveCustomCategories(customCategories)
  }, [customCategories])

  useEffect(() => {
    moneyStorage.saveCategoryBudgets(categoryBudgets)
  }, [categoryBudgets])

  const availableCategories = useMemo(
    () => getAllExpenseCategories(customCategories),
    [customCategories],
  )

  // Single source of truth for all KPIs, Budgets, and Alerts (exact paise math!)
  const monthStats = useMemo(
    () => computeMoneyStats(transactions, categoryBudgets, selectedMonth),
    [transactions, categoryBudgets, selectedMonth],
  )
  const currentMonthBudgetItems = monthStats.budgetItems
  const budgetAlerts = monthStats.budgetAlerts
  const monthSpent = monthStats.spentThisMonth
  const totalBudgetCap = monthStats.totalBudgetLimit
  const remainingBudget = monthStats.remainingBudget
  const unbudgetedSpend = monthStats.unbudgetedSpend

  const hygieneIssueCount = useMemo(() => {
    const dupCount = deduplicateTransactions(transactions).duplicates.length
    const outCount = findSuspiciousOutliers(transactions).length
    return dupCount + outCount
  }, [transactions])

  const notifyIfBudgetCrossed = (
    nextTxs: Transaction[],
    nextBudgets: CategoryBudgets,
    monthIso: string,
  ) => {
    const prevLevels = new Map(
      computeMoneyStats(transactions, categoryBudgets, monthIso).budgetItems.map(
        (b) => [b.category, b.level],
      ),
    )
    const nextItems = computeMoneyStats(
      nextTxs,
      nextBudgets,
      monthIso,
    ).budgetItems
    const crossed: string[] = []
    for (const item of nextItems) {
      const prev = prevLevels.get(item.category) ?? 'on-track'
      if (prev !== 'exceeded' && item.level === 'exceeded') {
        crossed.push(
          `${item.category} crossed 100% (${formatINR(item.spent)} / ${formatINR(item.limit)})`,
        )
      } else if (prev === 'on-track' && item.level === 'approaching') {
        crossed.push(
          `${item.category} reached ${Math.round(item.percent)}% (${formatINR(item.spent)} / ${formatINR(item.limit)})`,
        )
      }
    }
    if (crossed.length > 0) setAlertToast(crossed.join(' · '))
  }

  const monthTxCount = useMemo(
    () => transactions.filter((tx) => tx.date.startsWith(selectedMonth)).length,
    [transactions, selectedMonth],
  )

  const periodTransactions = useMemo(() => {
    if (allMonthsMode) return transactions
    return transactions.filter((tx) =>
      reportMode === 'daily'
        ? tx.date === selectedDate
        : tx.date.startsWith(selectedMonth),
    )
  }, [transactions, allMonthsMode, reportMode, selectedDate, selectedMonth])

  const periodBreakdown = useMemo(
    () => computeSpendingBreakdown(periodTransactions, excludeUdhaarAndTransfers),
    [periodTransactions, excludeUdhaarAndTransfers],
  )

  const displayedTransactions = useMemo(() => {
    const filtered = periodTransactions.filter((tx) => {
      if (activeCategoryFilter === 'All') return true
      if (activeCategoryFilter === 'Borrowed') return tx.type === 'borrowed'
      if (activeCategoryFilter === 'Lent') return tx.type === 'lent'
      return tx.type === 'expense' && tx.category === activeCategoryFilter
    })
    return [...filtered].sort((a, b) => {
      switch (sortOption) {
        case 'oldest':
          return txTimestamp(a).localeCompare(txTimestamp(b))
        case 'highest':
          return b.amount - a.amount
        case 'lowest':
          return a.amount - b.amount
        case 'newest':
        default:
          return txTimestamp(b).localeCompare(txTimestamp(a))
      }
    })
  }, [periodTransactions, activeCategoryFilter, sortOption])

  const udhaarBalances = useMemo<UdhaarBalance[]>(() => {
    const map = new Map<string, UdhaarBalance>()
    const udhaarTxs = transactions
      .filter((t) => t.type === 'borrowed' || t.type === 'lent')
      .sort((a, b) => txTimestamp(b).localeCompare(txTimestamp(a)))

    for (const tx of udhaarTxs) {
      const displayPerson = titleCase(
        tx.person ||
          tx.description.replace(/^(borrowed from|lent to)\s+/i, '').trim() ||
          'Friend',
      )
      const key = normalizeMerchantKey(displayPerson)
      const existing: UdhaarBalance = map.get(key) ?? {
        person: displayPerson,
        personKey: key,
        totalBorrowed: 0,
        totalLent: 0,
        lifetimeBorrowed: 0,
        lifetimeLent: 0,
        netBalance: 0,
        unsettledCount: 0,
        totalCount: 0,
        transactions: [],
      }

      existing.totalCount += 1
      existing.transactions.push(tx)
      if (tx.type === 'borrowed') {
        existing.lifetimeBorrowed += tx.amount
        if (!tx.settled) {
          existing.totalBorrowed += tx.amount
          existing.unsettledCount += 1
        }
      } else {
        existing.lifetimeLent += tx.amount
        if (!tx.settled) {
          existing.totalLent += tx.amount
          existing.unsettledCount += 1
        }
      }
      existing.netBalance = existing.totalLent - existing.totalBorrowed
      map.set(key, existing)
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.unsettledCount > 0 && b.unsettledCount === 0) return -1
      if (a.unsettledCount === 0 && b.unsettledCount > 0) return 1
      return Math.abs(b.netBalance) - Math.abs(a.netBalance)
    })
  }, [transactions])

  const netUdhaar = monthStats.netUdhaar

  const enqueueSuggestions = (incoming: RuleSuggestion[]) => {
    if (incoming.length === 0) return
    setSuggestionQueue((prev) => {
      const existingKeys = new Set(prev.map((s) => s.merchantKey))
      const fresh = incoming.filter(
        (s) => !merchantRules[s.merchantKey] && !existingKeys.has(s.merchantKey),
      )
      return [...fresh, ...prev]
    })
  }

  const handleParseNote = (raw: string, date: string) => {
    const result = parseDailyNote(raw, date, merchantRules)
    if (result.transactions.length > 0) {
      const nextTxs = [...result.transactions, ...transactions]
      setTransactions(nextTxs)
      const targetMonth = date.slice(0, 7)
      setSelectedDate(date)
      setSelectedMonth(targetMonth)
      enqueueSuggestions(result.suggestions)
      notifyIfBudgetCrossed(nextTxs, categoryBudgets, targetMonth)
    }
    return {
      added: result.transactions.length,
      expenses: result.transactions.filter((t) => t.type === 'expense').length,
      udhaar: result.transactions.filter((t) => t.type !== 'expense').length,
      unparsed: result.unparsedLines.length,
    }
  }

  const handlePreviewCsv = (raw: string, defaultDate: string) => {
    const preview = previewBankCsv(raw, merchantRules, transactions, defaultDate)
    setCsvPreview(preview)
  }

  const handleRemapCsvColumns = (override: CsvColumnOverride) => {
    if (!csvPreview) return
    const nextPreview = previewBankCsv(
      csvPreview.rawCsv,
      merchantRules,
      transactions,
      csvPreview.defaultDate,
      override,
    )
    setCsvPreview(nextPreview)
  }

  const handleConfirmCsvImport = (
    switchToMonth: string | null,
    updateExistingDuplicates: boolean,
  ) => {
    if (!csvPreview) return
    const hasUpdates =
      updateExistingDuplicates && csvPreview.duplicateMatches.length > 0
    if (csvPreview.toImport.length === 0 && !hasUpdates) {
      setCsvPreview(null)
      return
    }

    let workingTxs = transactions
    let updatedCount = 0
    if (hasUpdates) {
      const updatesById = new Map(
        csvPreview.duplicateMatches.map((m) => [m.matchedExisting.id, m.incoming]),
      )
      workingTxs = transactions.map((existing) => {
        const incoming = updatesById.get(existing.id)
        if (!incoming) return existing
        updatedCount += 1
        return {
          ...existing,
          description: incoming.description,
          merchantKey: incoming.merchantKey,
          refId: incoming.refId ?? existing.refId,
          category: incoming.category,
        }
      })
    }

    const { unique: nextTxs } = deduplicateTransactions([
      ...csvPreview.toImport,
      ...workingTxs,
    ])
    setTransactions(nextTxs)
    const latestDate = csvPreview.toImport
      .map((t) => t.date)
      .sort()
      .at(-1)
    const targetMonth =
      switchToMonth ?? (latestDate ? latestDate.slice(0, 7) : selectedMonth)
    if (switchToMonth) {
      setSelectedMonth(switchToMonth)
      setAllMonthsMode(false)
      setReportMode('monthly')
      if (latestDate) setSelectedDate(latestDate)
    } else if (latestDate) {
      setSelectedDate(latestDate)
    }
    enqueueSuggestions(csvPreview.suggestions)
    notifyIfBudgetCrossed(nextTxs, categoryBudgets, targetMonth)

    if (updatedCount > 0 && csvPreview.toImport.length > 0) {
      setAlertToast(
        `Imported ${csvPreview.toImport.length} new and updated ${updatedCount} existing transaction${updatedCount === 1 ? '' : 's'}.`,
      )
    } else if (updatedCount > 0) {
      setAlertToast(
        `Updated ${updatedCount} existing duplicate transaction${updatedCount === 1 ? '' : 's'} (notes preserved).`,
      )
    }
    setCsvPreview(null)
    setShowAddModal(false)
  }

  const handleViewMonthTransactions = (monthIso: string) => {
    setSelectedMonth(monthIso)
    setAllMonthsMode(false)
    setReportMode('monthly')
    setActiveCategoryFilter('All')
    setActiveTab('transactions')
    setCsvPreview(null)
    setShowAddModal(false)
  }

  const handleOpenMonthReport = (monthIso: string) => {
    setSelectedMonth(monthIso)
    setAllMonthsMode(false)
    setReportMonthOverride((prev) => ({
      month: monthIso,
      nonce: (prev?.nonce ?? 0) + 1,
    }))
    setActiveTab('reports')
    setCsvPreview(null)
    setShowAddModal(false)
  }

  const handleRemoveDuplicates = () => {
    const { unique, duplicates } = deduplicateTransactions(transactions)
    if (duplicates.length === 0) return
    setTransactions(unique)
    setAlertToast(
      `Removed ${duplicates.length} duplicate transaction${duplicates.length === 1 ? '' : 's'}.`,
    )
  }

  const handleWipeForReimport = () => {
    setTransactions([])
    setShowAddModal(true)
    setAlertToast('All transactions cleared. Upload your CSV to re-import cleanly.')
  }

  const handleImportCsv = (raw: string, defaultDate: string) => {
    const result = parseCsvOrStatement(raw, merchantRules, defaultDate)
    if (result.transactions.length > 0) {
      const nextTxs = [...result.transactions, ...transactions]
      setTransactions(nextTxs)
      const latestDate = result.transactions
        .map((t) => t.date)
        .sort()
        .at(-1)
      const targetMonth = latestDate ? latestDate.slice(0, 7) : selectedMonth
      if (latestDate) {
        setSelectedDate(latestDate)
        setSelectedMonth(targetMonth)
      }
      enqueueSuggestions(result.suggestions)
      notifyIfBudgetCrossed(nextTxs, categoryBudgets, targetMonth)
    }
    return {
      added: result.transactions.length,
      expenses: result.transactions.filter((t) => t.type === 'expense').length,
      udhaar: result.transactions.filter((t) => t.type !== 'expense').length,
      unparsed: result.unparsedLines.length,
    }
  }

  const handleSaveRule = (merchantKey: string, category: ExpenseCategory) => {
    const normalized = normalizeMerchantKey(merchantKey)
    if (!normalized) return
    setMerchantRules((prev) => ({ ...prev, [normalized]: category }))
    setTransactions((prev) =>
      prev.map((tx) => {
        if (tx.type !== 'expense') return tx
        const txKey = normalizeMerchantKey(tx.description)
        return txKey === normalized || txKey.includes(normalized)
          ? { ...tx, category }
          : tx
      }),
    )
    setSuggestionQueue((prev) => prev.filter((s) => s.merchantKey !== normalized))
  }

  const handleDeleteRule = (merchantKey: string) => {
    setMerchantRules((prev) => {
      const next = { ...prev }
      delete next[merchantKey]
      return next
    })
  }

  const handleSaveBudget = (category: ExpenseCategory, limit: number | null) => {
    const nextBudgets = { ...categoryBudgets }
    if (!limit || limit <= 0) delete nextBudgets[category]
    else nextBudgets[category] = Math.round(limit)
    setCategoryBudgets(nextBudgets)
    notifyIfBudgetCrossed(transactions, nextBudgets, selectedMonth)
  }

  const handleAddCustomCategory = (name: string) => {
    const clean = name.trim()
    if (!clean) return
    const exists = availableCategories.some(
      (c) => c.toLowerCase() === clean.toLowerCase(),
    )
    if (!exists) setCustomCategories((prev) => [...prev, clean])
  }

  const handleDeleteCustomCategory = (name: string) => {
    setCustomCategories((prev) => prev.filter((c) => c !== name))
    setCategoryBudgets((prev) => {
      const next = { ...prev }
      delete next[name]
      return next
    })
  }

  const handleUpdateNote = (id: string, note: string) => {
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === id ? { ...tx, notes: note } : tx)),
    )
  }

  const handleSaveEditedTransaction = (updated: Transaction) => {
    const nextTxs = transactions.map((tx) =>
      tx.id === updated.id ? updated : tx,
    )
    setTransactions(nextTxs)
    setEditingTx(null)
    notifyIfBudgetCrossed(nextTxs, categoryBudgets, updated.date.slice(0, 7))
    if (
      updated.type === 'expense' &&
      updated.category !== 'Udhaar' &&
      updated.merchantKey &&
      !merchantRules[updated.merchantKey]
    ) {
      enqueueSuggestions([
        {
          merchantKey: updated.merchantKey,
          displayName: updated.description,
          category: updated.category,
        },
      ])
    }
  }

  const handleDeleteTransaction = (id: string) => {
    setTransactions((prev) => prev.filter((tx) => tx.id !== id))
  }

  const handleMarkSettled = (personKey: string) => {
    setTransactions((prev) =>
      prev.map((tx) => {
        if (tx.type === 'expense') return tx
        const txPersonKey = normalizeMerchantKey(
          tx.person || tx.description.replace(/^(borrowed from|lent to)\s+/i, ''),
        )
        return txPersonKey === personKey ? { ...tx, settled: true } : tx
      }),
    )
  }

  const handleQuickAddUdhaar = (entry: {
    type: 'borrowed' | 'lent'
    person: string
    amount: number
    date: string
    notes: string
  }) => {
    const cleanPerson = titleCase(entry.person)
    const tx: Transaction = {
      id: generateTransactionId('udhaar'),
      date: entry.date,
      time: getCurrentTime24(),
      description:
        entry.type === 'borrowed'
          ? `Borrowed from ${cleanPerson}`
          : `Lent to ${cleanPerson}`,
      merchantKey: normalizeMerchantKey(cleanPerson),
      amount: entry.amount,
      type: entry.type,
      category: 'Udhaar',
      person: cleanPerson,
      notes: entry.notes,
      settled: false,
      source: 'manual',
      createdAt: new Date().toISOString(),
    }
    setTransactions((prev) => [tx, ...prev])
  }

  const handleSendCopilotMessage = async (text: string) => {
    const userMsg: MoneyCopilotMessage = {
      id: makeMsgId(),
      role: 'user',
      content: text,
      timestamp: new Date().toISOString(),
    }
    setCopilotMessages((prev) => [...prev, userMsg])
    setCopilotSending(true)
    try {
      const response = await sendMoneyCopilotMessage(text, copilotMessages, {
        transactions,
        merchantRules,
        customCategories,
        categoryBudgets,
        udhaarBalances,
        activeMonth: selectedMonth,
        activeCategoryFilter,
      })
      setCopilotMessages((prev) => [
        ...prev,
        {
          id: makeMsgId(),
          role: 'assistant',
          content: response.reply,
          timestamp: new Date().toISOString(),
          proposedActions: response.proposedActions,
          appliedActionIds: [],
          dismissedActionIds: [],
          usedLiveAI: response.usedLiveAI,
          retryPrompt: response.retryPrompt,
        },
      ])
    } finally {
      setCopilotSending(false)
    }
  }

  const applyActionBatch = (messageId: string, actions: ProposedAction[]) => {
    if (actions.length === 0) return
    setUndoSnapshot({
      label:
        actions.length === 1
          ? 'Applied AI action'
          : `Applied ${actions.length} AI actions`,
      transactions,
      merchantRules,
      customCategories,
      categoryBudgets,
    })

    const next = applyCopilotActions(
      { transactions, merchantRules, customCategories, categoryBudgets },
      actions,
      selectedDate,
    )
    setCustomCategories(next.customCategories)
    setMerchantRules(next.merchantRules)
    setCategoryBudgets(next.categoryBudgets)
    setTransactions(next.transactions)
    notifyIfBudgetCrossed(next.transactions, next.categoryBudgets, selectedMonth)

    const appliedIds = actions.map((a) => a.id)
    setCopilotMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              appliedActionIds: Array.from(
                new Set([...(m.appliedActionIds ?? []), ...appliedIds]),
              ),
            }
          : m,
      ),
    )
  }

  const handleDismissAction = (messageId: string, actionId: string) => {
    setCopilotMessages((prev) =>
      prev.map((m) =>
        m.id === messageId
          ? {
              ...m,
              dismissedActionIds: Array.from(
                new Set([...(m.dismissedActionIds ?? []), actionId]),
              ),
            }
          : m,
      ),
    )
  }

  const handleUndoLastAction = () => {
    if (!undoSnapshot) return
    setTransactions(undoSnapshot.transactions)
    setMerchantRules(undoSnapshot.merchantRules)
    setCustomCategories(undoSnapshot.customCategories)
    setCategoryBudgets(undoSnapshot.categoryBudgets)
    setUndoSnapshot(null)
  }

  const handleResetDemoData = () => {
    const seed = moneyStorage.resetToSeed()
    setTransactions(seed.transactions)
    setMerchantRules(seed.merchantRules)
    setCustomCategories(seed.customCategories)
    setCategoryBudgets(seed.categoryBudgets)
    setSuggestionQueue([])
    setActiveCategoryFilter('All')
    setSelectedDate(getTodayISO())
    setSelectedMonth(getCurrentMonthISO())
    setAllMonthsMode(false)
    setReportMonthOverride(null)
    setAlertToast(null)
    setUndoSnapshot(null)
  }

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1 space-y-6">
        <WorkspacePageHeader<MoneyTab>
          pageName="Money Manager"
          title="Money Manager"
          subtitle="Track daily expenses, monthly category caps, merchant rules, and Udhaar balances."
          tabs={[
            { id: 'transactions', label: 'Transactions', badge: displayedTransactions.length },
            {
              id: 'budgets',
              label: 'Budgets & Charts',
              badge: budgetAlerts.length > 0 ? budgetAlerts.length : undefined,
            },
            {
              id: 'udhaar',
              label: 'Udhaar',
              badge: udhaarBalances.filter((b) => b.netBalance !== 0).length || undefined,
            },
            { id: 'reports', label: 'Reports' },
          ]}
          activeTab={activeTab}
          onTabChange={setActiveTab}
          actions={
            <>
              <button
                type="button"
                onClick={() => setShowAddModal(true)}
                className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Expense
              </button>
              <button
                type="button"
                onClick={() => setCopilotOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  copilotOpen
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#263042] bg-[#11161f] text-slate-200 hover:border-[#36445c]'
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                AI Copilot
                {budgetAlerts.length > 0 && (
                  <span className="rounded-full bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                    {budgetAlerts.length}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={handleResetDemoData}
                title="Reset sample data"
                className="inline-flex items-center rounded-lg border border-[#263042] bg-[#11161f] p-2 text-slate-400 hover:text-slate-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </>
          }
        />

        {/* Obvious Month Switcher Bar beside KPI / Transactions header */}
        {activeTab !== 'reports' && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-[#263042] bg-[#11161f] p-0.5">
                <button
                  type="button"
                  aria-label="Previous month"
                  onClick={() => {
                    setSelectedMonth((prev) => shiftMonthIso(prev, -1))
                    setAllMonthsMode(false)
                    setReportMode('monthly')
                  }}
                  className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-[#1a2230] hover:text-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <span className="inline-flex items-center gap-1.5 px-2.5 text-xs font-semibold tabular-nums text-slate-100">
                  <CalendarDays className="h-3.5 w-3.5 text-emerald-400" />
                  {selectedMonth}
                  <span className="rounded-full bg-[#1a2230] px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
                    {monthTxCount}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label="Next month"
                  onClick={() => {
                    setSelectedMonth((prev) => shiftMonthIso(prev, 1))
                    setAllMonthsMode(false)
                    setReportMode('monthly')
                  }}
                  className="rounded-md p-1.5 text-slate-300 transition-colors hover:bg-[#1a2230] hover:text-white"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setAllMonthsMode((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  allMonthsMode
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-[#263042] bg-[#11161f] text-slate-300 hover:border-[#36445c] hover:text-slate-100'
                }`}
              >
                All Months
                <span className="rounded-full bg-[#1a2230] px-1.5 py-0.5 text-[10px] font-medium tabular-nums text-slate-300">
                  {transactions.length}
                </span>
              </button>
            </div>
            {allMonthsMode && (
              <span className="text-[11px] text-slate-400">
                Showing all months in table · Budget KPIs reflect {selectedMonth}
              </span>
            )}
          </div>
        )}

        {/* Strict 3-Card Top KPI Strip */}
        <KpiStrip
          items={[
            {
              id: 'money-spent',
              label: 'Spent This Month',
              value: formatINR(monthSpent),
              meta: `Month: ${selectedMonth}`,
            },
            {
              id: 'money-remaining',
              label: 'Remaining Budget',
              value:
                totalBudgetCap > 0
                  ? remainingBudget < 0
                    ? `−${formatINR(Math.abs(remainingBudget))}`
                    : formatINR(remainingBudget)
                  : 'No cap set',
              meta:
                totalBudgetCap > 0
                  ? unbudgetedSpend > 0
                    ? `Of ${formatINR(totalBudgetCap)} budgeted · Unbudgeted: ${formatINR(unbudgetedSpend)}`
                    : `Of ${formatINR(totalBudgetCap)} total monthly limit`
                  : 'Set caps inside Budgets & Charts',
              valueClassName:
                totalBudgetCap > 0 && remainingBudget < 0
                  ? 'text-red-400'
                  : 'text-emerald-400',
            },
            {
              id: 'money-udhaar',
              label: 'Net Udhaar',
              value: `${netUdhaar > 0 ? '+' : netUdhaar < 0 ? '−' : ''}${formatINR(netUdhaar)}`,
              meta:
                netUdhaar < 0
                  ? 'Net amount I owe (Borrowed)'
                  : netUdhaar > 0
                    ? 'Net owed to me (Lent)'
                    : 'All friends settled up',
              valueClassName:
                netUdhaar < 0
                  ? 'text-red-400'
                  : netUdhaar > 0
                    ? 'text-green-400'
                    : 'text-slate-200',
            },
          ]}
        />

        {/* Main Dashboard Spending Breakdown Pie Chart (visible directly above sub-tabs) */}
        {activeTab !== 'reports' && (
          <div className="grid gap-4 lg:grid-cols-12 lg:items-stretch">
            <div className="lg:col-span-8">
              <CategoryPieChart
                transactions={periodTransactions}
                customCategories={customCategories}
                periodLabel={allMonthsMode ? 'All Months' : selectedMonth}
                excludeUdhaarAndTransfers={excludeUdhaarAndTransfers}
                activeCategoryFilter={activeCategoryFilter}
                onSelectCategory={(cat) => {
                  setActiveCategoryFilter(cat)
                  if (activeTab !== 'transactions') setActiveTab('transactions')
                }}
                onClarifyMisc={() => setClarifyScope(periodTransactions)}
                compact
              />
            </div>

            <aside className="flex flex-col justify-between gap-3 rounded-xl border border-[#1e2634] bg-[#11161f] p-4 sm:p-5 lg:col-span-4">
              <div className="space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">
                    Spend Hygiene &amp; Cash Flow
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Toggle non-expense items and clarify Miscellaneous transfers.
                  </p>
                </div>

                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-[#263042] bg-[#0d1118] px-3 py-2 text-xs text-slate-200">
                  <input
                    type="checkbox"
                    checked={excludeUdhaarAndTransfers}
                    onChange={(e) => setExcludeUdhaarAndTransfers(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-500"
                  />
                  Exclude Udhaar &amp; Transfers
                </label>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-[#1e2634] bg-[#0d1118] p-2.5">
                    <p className="text-[10px] text-slate-400">Udhaar Given</p>
                    <p className="mt-0.5 font-semibold tabular-nums text-green-400">
                      {formatINR(periodBreakdown.udhaarGiven)}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#1e2634] bg-[#0d1118] p-2.5">
                    <p className="text-[10px] text-slate-400">Taken / Repaid</p>
                    <p className="mt-0.5 font-semibold tabular-nums text-red-400">
                      {formatINR(periodBreakdown.udhaarTakenOrRepaid)}
                    </p>
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg border border-[#1e2634] bg-[#0d1118] px-2.5 py-2">
                    <span className="text-[10px] text-slate-400">Family / Self Transfers</span>
                    <span className="font-semibold tabular-nums text-slate-200">
                      {formatINR(periodBreakdown.transfers)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={periodBreakdown.pendingMiscCount === 0}
                onClick={() => setClarifyScope(periodTransactions)}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-300 disabled:cursor-default disabled:bg-[#1a2230] disabled:text-emerald-300"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {periodBreakdown.pendingMiscCount > 0
                  ? `Clarify Misc (${periodBreakdown.pendingMiscCount}) · ${formatINR(periodBreakdown.pendingMiscTotal)}`
                  : 'All Transactions Clarified'}
              </button>
            </aside>
          </div>
        )}

        {alertToast && (
          <div
            role="alert"
            className="flex items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-200"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" />
              {alertToast}
            </span>
            <button
              type="button"
              onClick={() => setAlertToast(null)}
              aria-label="Dismiss alert"
              className="rounded p-1 hover:bg-amber-500/20"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {undoSnapshot && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 text-xs font-medium text-emerald-200"
          >
            <span>{undoSnapshot.label}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleUndoLastAction}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-500 px-2.5 py-1 text-xs font-semibold text-slate-950"
              >
                <Undo2 className="h-3 w-3" />
                Undo
              </button>
              <button
                type="button"
                onClick={() => setUndoSnapshot(null)}
                aria-label="Dismiss undo"
                className="rounded p-1 hover:bg-emerald-500/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Inline Rule Suggestion (when unmapped shop added/edited) */}
        {suggestionQueue.length > 0 && activeTab === 'transactions' && (
          <MerchantRulesBar
            rules={merchantRules}
            availableCategories={availableCategories}
            customCategories={customCategories}
            suggestion={suggestionQueue[0] ?? null}
            onSaveRule={handleSaveRule}
            onDeleteRule={handleDeleteRule}
            onDismissSuggestion={() => setSuggestionQueue((prev) => prev.slice(1))}
          />
        )}

        {/* Sub-Tab 1: Transactions */}
        {activeTab === 'transactions' && (
          <TransactionsTable
            transactions={displayedTransactions}
            availableCategories={availableCategories}
            customCategories={customCategories}
            activeCategoryFilter={activeCategoryFilter}
            sortOption={sortOption}
            hygieneIssueCount={hygieneIssueCount}
            onOpenDataHygiene={() => setShowHygieneModal(true)}
            onCategoryFilterChange={setActiveCategoryFilter}
            onSortChange={setSortOption}
            onUpdateNote={handleUpdateNote}
            onEditTransaction={setEditingTx}
            onDeleteTransaction={handleDeleteTransaction}
          />
        )}

        {/* Sub-Tab 2: Budgets & Charts */}
        {activeTab === 'budgets' && (
          <div className="space-y-6">
            <MonthlyBudgetsCard
              month={selectedMonth}
              budgetItems={currentMonthBudgetItems}
              availableCategories={availableCategories}
              customCategories={customCategories}
              onSaveBudget={handleSaveBudget}
              onFilterCategory={(cat) => {
                setReportMode('monthly')
                setActiveCategoryFilter(cat)
                setActiveTab('transactions')
              }}
            />

            <ReportsSection
              mode={reportMode}
              selectedDate={selectedDate}
              selectedMonth={selectedMonth}
              periodTransactions={periodTransactions}
              availableCategories={availableCategories}
              customCategories={customCategories}
              activeCategoryFilter={activeCategoryFilter}
              onModeChange={setReportMode}
              onDateChange={setSelectedDate}
              onMonthChange={setSelectedMonth}
              onSelectCategory={(cat) => {
                setActiveCategoryFilter(cat)
                if (cat !== 'All') setActiveTab('transactions')
              }}
            />

            <CustomCategoriesCard
              customCategories={customCategories}
              onAddCategory={handleAddCustomCategory}
              onDeleteCategory={handleDeleteCustomCategory}
            />

            <MerchantRulesBar
              rules={merchantRules}
              availableCategories={availableCategories}
              customCategories={customCategories}
              suggestion={suggestionQueue[0] ?? null}
              onSaveRule={handleSaveRule}
              onDeleteRule={handleDeleteRule}
              onDismissSuggestion={() => setSuggestionQueue((prev) => prev.slice(1))}
            />
          </div>
        )}

        {/* Sub-Tab 3: Udhaar */}
        {activeTab === 'udhaar' && (
          <UdhaarLedger
            balances={udhaarBalances}
            onMarkSettled={handleMarkSettled}
            onQuickAddUdhaar={handleQuickAddUdhaar}
            onFilterByType={(type) => {
              setActiveCategoryFilter(type)
              setActiveTab('transactions')
            }}
          />
        )}

        {/* Sub-Tab 4: Custom Date-Range Reports */}
        {activeTab === 'reports' && (
          <MoneyReportsTab
            key={
              reportMonthOverride
                ? `month-${reportMonthOverride.month}-${reportMonthOverride.nonce}`
                : 'default'
            }
            transactions={transactions}
            availableCategories={availableCategories}
            customCategories={customCategories}
            initialMonth={reportMonthOverride?.month ?? null}
            excludeUdhaarAndTransfers={excludeUdhaarAndTransfers}
            onToggleExcludeUdhaarAndTransfers={setExcludeUdhaarAndTransfers}
            onOpenClarifyRange={(rangeTxs) => setClarifyScope(rangeTxs)}
          />
        )}
      </div>

      {/* Collapsible Docked Right-Side AI Copilot Pane */}
      <MoneyCopilotDrawer
        open={copilotOpen}
        messages={copilotMessages}
        isSending={copilotSending}
        budgetAlerts={budgetAlerts}
        transactions={transactions}
        merchantRules={merchantRules}
        categoryBudgets={categoryBudgets}
        onClose={() => setCopilotOpen(false)}
        onSendMessage={handleSendCopilotMessage}
        onApplyAction={(msgId, action) => applyActionBatch(msgId, [action])}
        onApplyAllActions={applyActionBatch}
        onDismissAction={handleDismissAction}
        onReviewCategory={(cat) => {
          setReportMode('monthly')
          setActiveCategoryFilter(cat)
          setActiveTab('transactions')
        }}
      />

      {/* + Add Expense Modal (Daily Note Parser / CSV Import) */}
      {showAddModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add Expense"
          onClick={() => setShowAddModal(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-xl border border-[#263042] bg-[#11161f] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#1e2634] px-5 py-3.5">
              <h2 className="text-sm font-semibold text-slate-100">
                Add Expense (Daily Note / CSV)
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close modal"
                className="rounded-md p-1 text-slate-400 hover:bg-[#1a2230] hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-4">
              <InputPanel
                defaultDate={selectedDate}
                onDateChange={(nextDate) => {
                  setSelectedDate(nextDate)
                  setSelectedMonth(nextDate.slice(0, 7))
                }}
                onParseNote={handleParseNote}
                onImportCsv={handleImportCsv}
                onPreviewCsv={handlePreviewCsv}
              />
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Sanity Check & Preview Modal */}
      {csvPreview && (
        <CsvPreviewModal
          preview={csvPreview}
          currentDashboardMonth={selectedMonth}
          onRemapColumns={handleRemapCsvColumns}
          onConfirm={handleConfirmCsvImport}
          onViewMonthTransactions={handleViewMonthTransactions}
          onOpenMonthReport={handleOpenMonthReport}
          onCancel={() => setCsvPreview(null)}
        />
      )}

      {/* Data Hygiene & Fix Duplicates Modal */}
      <DataHygieneModal
        open={showHygieneModal}
        transactions={transactions}
        onClose={() => setShowHygieneModal(false)}
        onRemoveDuplicates={handleRemoveDuplicates}
        onDeleteTransaction={handleDeleteTransaction}
        onWipeForReimport={handleWipeForReimport}
        onClarifyMisc={() => setClarifyScope(transactions)}
      />

      {/* Guided 1-by-1 Clarify Miscellaneous Modal */}
      {clarifyScope && (
        <ClarifyMiscModal
          open
          scopedTransactions={clarifyScope}
          allTransactions={transactions}
          customCategories={customCategories}
          onCommitTransactions={setTransactions}
          onAddCustomCategory={handleAddCustomCategory}
          onDoneAndViewReport={() => {
            setClarifyScope(null)
            setActiveTab('reports')
          }}
          onClose={() => setClarifyScope(null)}
        />
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <TransactionEditModal
          transaction={editingTx}
          availableCategories={availableCategories}
          onSave={handleSaveEditedTransaction}
          onClose={() => setEditingTx(null)}
        />
      )}
    </div>
  )
}
