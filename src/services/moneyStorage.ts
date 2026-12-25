import {
  DEFAULT_CATEGORY_BUDGETS,
  DEFAULT_MERCHANT_RULES,
  createSeedTransactions,
} from '../data/moneyConstants'
import type {
  CategoryBudgets,
  MerchantRules,
  Transaction,
} from '../types/money'
import { deduplicateTransactions } from '../utils/moneyCalculations'
import { emitSyncDirty } from './syncBus'

const STORAGE_KEYS = {
  transactions: 'lifeos.money.transactions.v1',
  merchantRules: 'lifeos.money.merchantRules.v1',
  customCategories: 'lifeos.money.customCategories.v1',
  categoryBudgets: 'lifeos.money.categoryBudgets.v1',
} as const

/**
 * Clean storage abstraction for Money Manager.
 * Persists locally and emits sync notifications for Supabase Cloud Sync.
 */
export interface MoneyStorageService {
  loadTransactions(): Transaction[]
  saveTransactions(transactions: Transaction[]): void
  loadMerchantRules(): MerchantRules
  saveMerchantRules(rules: MerchantRules): void
  loadCustomCategories(): string[]
  saveCustomCategories(categories: string[]): void
  loadCategoryBudgets(): CategoryBudgets
  saveCategoryBudgets(budgets: CategoryBudgets): void
  resetToSeed(): {
    transactions: Transaction[]
    merchantRules: MerchantRules
    customCategories: string[]
    categoryBudgets: CategoryBudgets
  }
}

function safeParseJSON<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export const moneyStorage: MoneyStorageService = {
  loadTransactions(): Transaction[] {
    const raw = localStorage.getItem(STORAGE_KEYS.transactions)
    const parsed = safeParseJSON<Transaction[]>(raw)
    if (raw !== null && Array.isArray(parsed)) {
      // Automatically enforce deduplication on load so duplicates never accumulate
      const { unique, duplicates } = deduplicateTransactions(parsed)
      if (duplicates.length > 0) {
        try {
          localStorage.setItem(STORAGE_KEYS.transactions, JSON.stringify(unique))
        } catch {
          // Ignore quota error
        }
      }
      return unique
    }
    const seed = createSeedTransactions()
    this.saveTransactions(seed)
    return seed
  },

  saveTransactions(transactions: Transaction[]): void {
    try {
      localStorage.setItem(
        STORAGE_KEYS.transactions,
        JSON.stringify(transactions),
      )
      emitSyncDirty('money-transactions')
    } catch {
      // Gracefully ignore storage quota issues in restricted browsers
    }
  },

  loadMerchantRules(): MerchantRules {
    const raw = localStorage.getItem(STORAGE_KEYS.merchantRules)
    const parsed = safeParseJSON<MerchantRules>(raw)
    if (raw !== null && parsed && typeof parsed === 'object') {
      return parsed
    }
    const seed = { ...DEFAULT_MERCHANT_RULES }
    this.saveMerchantRules(seed)
    return seed
  },

  saveMerchantRules(rules: MerchantRules): void {
    try {
      localStorage.setItem(STORAGE_KEYS.merchantRules, JSON.stringify(rules))
      emitSyncDirty('money-rules')
    } catch {
      // Gracefully ignore storage quota issues
    }
  },

  loadCustomCategories(): string[] {
    const raw = localStorage.getItem(STORAGE_KEYS.customCategories)
    const parsed = safeParseJSON<string[]>(raw)
    if (raw !== null && Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    }
    return []
  },

  saveCustomCategories(categories: string[]): void {
    try {
      localStorage.setItem(
        STORAGE_KEYS.customCategories,
        JSON.stringify(categories),
      )
      emitSyncDirty('money-custom-categories')
    } catch {
      // Gracefully ignore storage quota issues
    }
  },

  loadCategoryBudgets(): CategoryBudgets {
    const raw = localStorage.getItem(STORAGE_KEYS.categoryBudgets)
    const parsed = safeParseJSON<CategoryBudgets>(raw)
    if (raw !== null && parsed && typeof parsed === 'object') {
      return parsed
    }
    const seed = { ...DEFAULT_CATEGORY_BUDGETS }
    this.saveCategoryBudgets(seed)
    return seed
  },

  saveCategoryBudgets(budgets: CategoryBudgets): void {
    try {
      localStorage.setItem(
        STORAGE_KEYS.categoryBudgets,
        JSON.stringify(budgets),
      )
      emitSyncDirty('money-budgets')
    } catch {
      // Gracefully ignore storage quota issues
    }
  },

  resetToSeed() {
    const transactions = createSeedTransactions()
    const merchantRules = { ...DEFAULT_MERCHANT_RULES }
    const customCategories: string[] = []
    const categoryBudgets = { ...DEFAULT_CATEGORY_BUDGETS }
    this.saveTransactions(transactions)
    this.saveMerchantRules(merchantRules)
    this.saveCustomCategories(customCategories)
    this.saveCategoryBudgets(categoryBudgets)
    return { transactions, merchantRules, customCategories, categoryBudgets }
  },
}
