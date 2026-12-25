export type DefaultExpenseCategory =
  | 'Food & Snacks'
  | 'Stationery & Books'
  | 'Fuel & Travel'
  | 'Sports & Leisure'
  | 'Miscellaneous'

/** Supports the 5 built-in categories plus any user-created custom categories. */
export type ExpenseCategory = string

export type TransactionType = 'expense' | 'borrowed' | 'lent' | 'credit'

export type TransactionCategory = ExpenseCategory | 'Udhaar'

export type TransactionSource = 'note' | 'csv' | 'manual' | 'seed'

export type ReviewStatus = 'pending' | 'clarified' | 'skipped'

export type TransactionKind =
  | 'expense'
  | 'lend'
  | 'borrow'
  | 'repayment_given'
  | 'repayment_received'
  | 'family_transfer'
  | 'self_transfer'
  | 'reimbursement'
  | 'income'

export interface Transaction {
  id: string
  date: string // YYYY-MM-DD
  time: string // HH:mm (24-hour)
  description: string
  merchantKey: string // Normalized lowercase key for rule matching
  amount: number // Positive INR value (exact to 2 decimals)
  type: TransactionType
  category: TransactionCategory
  person?: string // Present for borrowed / lent Udhaar items
  notes: string
  refId?: string // Bank Chq/Ref No or 12-digit UPI UTR (never used as amount)
  settled?: boolean // Relevant for borrowed / lent Udhaar items
  source: TransactionSource
  createdAt: string // ISO timestamp
  // Optional backwards-compatible Clarify Misc & Udhaar-link fields
  reviewStatus?: ReviewStatus
  transactionKind?: TransactionKind
  counterpartyName?: string
  linkedUdhaarId?: string
  splitGroupId?: string
  clarificationNote?: string
}

export type MerchantRules = Record<string, ExpenseCategory>

/** Map of category name -> monthly spending cap in INR (positive number). */
export type CategoryBudgets = Record<string, number>

export interface RuleSuggestion {
  merchantKey: string
  displayName: string
  category: ExpenseCategory
}

export type ReportMode = 'daily' | 'monthly'

export type SortOption = 'newest' | 'oldest' | 'highest' | 'lowest'

export type CategoryFilter = 'All' | ExpenseCategory | 'Borrowed' | 'Lent'

export interface UdhaarBalance {
  person: string
  personKey: string
  totalBorrowed: number // Unsettled borrowed (I owe them)
  totalLent: number // Unsettled lent (They owe me)
  lifetimeBorrowed: number
  lifetimeLent: number
  /** Positive = they owe me (GREEN), Negative = I owe them (RED), Zero = settled */
  netBalance: number
  unsettledCount: number
  totalCount: number
  transactions: Transaction[]
}

export interface BudgetStatusItem {
  category: ExpenseCategory
  spent: number
  limit: number
  percent: number
  remaining: number // negative when over budget
  dailyAllowance: number // remaining / daysLeftInMonth (0 if exceeded)
  level: 'on-track' | 'approaching' | 'exceeded'
}

export type ProposedAction =
  | {
      id: string
      type: 'reclassify_transactions'
      reason: string
      updates: Array<{
        transactionId: string
        category: ExpenseCategory
        notes?: string
      }>
    }
  | {
      id: string
      type: 'save_merchant_rule'
      reason: string
      merchantKey: string
      category: ExpenseCategory
      applyRetroactively: boolean
    }
  | {
      id: string
      type: 'add_transaction'
      reason: string
      entries: Array<{
        amount: number
        description: string
        category: ExpenseCategory
        notes?: string
        date?: string
        time?: string
      }>
    }
  | {
      id: string
      type: 'add_udhaar'
      reason: string
      entry: {
        udhaarType: 'borrowed' | 'lent'
        person: string
        amount: number
        notes?: string
        date?: string
      }
    }
  | {
      id: string
      type: 'create_custom_category'
      reason: string
      name: string
    }
  | {
      id: string
      type: 'set_category_budget'
      reason: string
      category: ExpenseCategory
      /** null or 0 removes the monthly limit */
      limit: number | null
    }

export interface MoneyCopilotMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
  proposedActions?: ProposedAction[]
  appliedActionIds?: string[]
  dismissedActionIds?: string[]
  usedLiveAI?: boolean
  retryPrompt?: string
}

export interface MoneyUndoSnapshot {
  label: string
  transactions: Transaction[]
  merchantRules: MerchantRules
  customCategories: string[]
  categoryBudgets: CategoryBudgets
}
