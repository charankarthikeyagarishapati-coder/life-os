import {
  getAllExpenseCategories,
  getCurrentTime24,
} from '../data/moneyConstants'
import type {
  CategoryBudgets,
  MerchantRules,
  ProposedAction,
  Transaction,
} from '../types/money'
import {
  generateTransactionId,
  normalizeMerchantKey,
  titleCase,
} from './moneyParser'

export interface MoneyDataSnapshot {
  transactions: Transaction[]
  merchantRules: MerchantRules
  customCategories: string[]
  categoryBudgets: CategoryBudgets
}

function addCustomCategoryIfMissing(
  existing: string[],
  candidate: string,
): string[] {
  const clean = candidate.trim()
  if (!clean || clean === 'Udhaar') return existing
  const alreadyExists = getAllExpenseCategories(existing).some(
    (c) => c.toLowerCase() === clean.toLowerCase(),
  )
  return alreadyExists ? existing : [...existing, clean]
}

export function applyCopilotActions(
  current: MoneyDataSnapshot,
  actions: ProposedAction[],
  defaultDate: string,
): MoneyDataSnapshot {
  let transactions = [...current.transactions]
  let merchantRules = { ...current.merchantRules }
  let customCategories = [...current.customCategories]
  let categoryBudgets = { ...current.categoryBudgets }

  for (const action of actions) {
    if (action.type === 'create_custom_category') {
      customCategories = addCustomCategoryIfMissing(
        customCategories,
        action.name,
      )
      continue
    }

    if (action.type === 'reclassify_transactions') {
      const updateMap = new Map(
        action.updates.map((u) => [u.transactionId, u]),
      )
      for (const upd of action.updates) {
        customCategories = addCustomCategoryIfMissing(
          customCategories,
          upd.category,
        )
      }
      transactions = transactions.map((tx) => {
        const upd = updateMap.get(tx.id)
        if (!upd) return tx
        return {
          ...tx,
          category: upd.category,
          notes: upd.notes !== undefined ? upd.notes : tx.notes,
        }
      })
      continue
    }

    if (action.type === 'save_merchant_rule') {
      const key = normalizeMerchantKey(action.merchantKey)
      if (!key) continue
      customCategories = addCustomCategoryIfMissing(
        customCategories,
        action.category,
      )
      merchantRules = { ...merchantRules, [key]: action.category }
      if (action.applyRetroactively) {
        transactions = transactions.map((tx) => {
          if (tx.type !== 'expense') return tx
          const txKey = normalizeMerchantKey(tx.description)
          if (txKey === key || txKey.includes(key)) {
            return { ...tx, category: action.category }
          }
          return tx
        })
      }
      continue
    }

    if (action.type === 'add_transaction') {
      const created: Transaction[] = []
      for (const entry of action.entries) {
        customCategories = addCustomCategoryIfMissing(
          customCategories,
          entry.category,
        )
        created.push({
          id: generateTransactionId('ai'),
          date: entry.date || defaultDate,
          time: entry.time || getCurrentTime24(),
          description: entry.description,
          merchantKey: normalizeMerchantKey(entry.description),
          amount: entry.amount,
          type: 'expense',
          category: entry.category,
          notes: entry.notes ?? '',
          source: 'manual',
          createdAt: new Date().toISOString(),
        })
      }
      transactions = [...created, ...transactions]
      continue
    }

    if (action.type === 'add_udhaar') {
      const e = action.entry
      const person = titleCase(e.person)
      const tx: Transaction = {
        id: generateTransactionId('ai-udhaar'),
        date: e.date || defaultDate,
        time: getCurrentTime24(),
        description:
          e.udhaarType === 'borrowed'
            ? `Borrowed from ${person}`
            : `Lent to ${person}`,
        merchantKey: normalizeMerchantKey(person),
        amount: e.amount,
        type: e.udhaarType,
        category: 'Udhaar',
        person,
        notes: e.notes ?? '',
        settled: false,
        source: 'manual',
        createdAt: new Date().toISOString(),
      }
      transactions = [tx, ...transactions]
      continue
    }

    if (action.type === 'set_category_budget') {
      if (!action.limit || action.limit <= 0) {
        const next = { ...categoryBudgets }
        delete next[action.category]
        categoryBudgets = next
      } else {
        customCategories = addCustomCategoryIfMissing(
          customCategories,
          action.category,
        )
        categoryBudgets = {
          ...categoryBudgets,
          [action.category]: Math.round(action.limit),
        }
      }
    }
  }

  return { transactions, merchantRules, customCategories, categoryBudgets }
}
