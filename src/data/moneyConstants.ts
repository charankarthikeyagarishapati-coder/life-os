import type {
  BudgetStatusItem,
  CategoryBudgets,
  DefaultExpenseCategory,
  ExpenseCategory,
  MerchantRules,
  Transaction,
} from '../types/money'

export const DEFAULT_EXPENSE_CATEGORIES: DefaultExpenseCategory[] = [
  'Food & Snacks',
  'Stationery & Books',
  'Fuel & Travel',
  'Sports & Leisure',
  'Miscellaneous',
]

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  ...DEFAULT_EXPENSE_CATEGORIES,
]

export interface CategoryMeta {
  label: ExpenseCategory
  chartColor: string
  badgeClass: string
  dotClass: string
}

export const CATEGORY_META: Record<string, CategoryMeta> = {
  'Food & Snacks': {
    label: 'Food & Snacks',
    chartColor: '#10b981', // emerald-500
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  'Stationery & Books': {
    label: 'Stationery & Books',
    chartColor: '#06b6d4', // cyan-500
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    dotClass: 'bg-cyan-400',
  },
  'Fuel & Travel': {
    label: 'Fuel & Travel',
    chartColor: '#f59e0b', // amber-500
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  'Sports & Leisure': {
    label: 'Sports & Leisure',
    chartColor: '#8b5cf6', // violet-500
    badgeClass: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
    dotClass: 'bg-violet-400',
  },
  Miscellaneous: {
    label: 'Miscellaneous',
    chartColor: '#64748b', // slate-500
    badgeClass: 'border-slate-400/40 bg-slate-600/25 text-slate-200',
    dotClass: 'bg-slate-400',
  },
  // Clarify Miscellaneous student & daily shortcut categories
  Food: {
    label: 'Food',
    chartColor: '#10b981', // emerald-500
    badgeClass: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
    dotClass: 'bg-emerald-400',
  },
  'Petrol / Fuel': {
    label: 'Petrol / Fuel',
    chartColor: '#f59e0b', // amber-500
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
    dotClass: 'bg-amber-400',
  },
  Travel: {
    label: 'Travel',
    chartColor: '#0ea5e9', // sky-500
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    dotClass: 'bg-sky-400',
  },
  Groceries: {
    label: 'Groceries',
    chartColor: '#84cc16', // lime-500
    badgeClass: 'border-lime-400/40 bg-lime-500/15 text-lime-200',
    dotClass: 'bg-lime-400',
  },
  'Bills / Recharge': {
    label: 'Bills / Recharge',
    chartColor: '#6366f1', // indigo-500
    badgeClass: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    dotClass: 'bg-indigo-400',
  },
  'College / Hostel': {
    label: 'College / Hostel',
    chartColor: '#06b6d4', // cyan-500
    badgeClass: 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200',
    dotClass: 'bg-cyan-400',
  },
  Shopping: {
    label: 'Shopping',
    chartColor: '#ec4899', // pink-500
    badgeClass: 'border-pink-400/40 bg-pink-500/15 text-pink-200',
    dotClass: 'bg-pink-400',
  },
  Entertainment: {
    label: 'Entertainment',
    chartColor: '#8b5cf6', // violet-500
    badgeClass: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
    dotClass: 'bg-violet-400',
  },
  Health: {
    label: 'Health',
    chartColor: '#f43f5e', // rose-500
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
    dotClass: 'bg-rose-400',
  },
  Education: {
    label: 'Education',
    chartColor: '#14b8a6', // teal-500
    badgeClass: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
    dotClass: 'bg-teal-400',
  },
  Transfer: {
    label: 'Transfer',
    chartColor: '#94a3b8', // slate-400
    badgeClass: 'border-slate-500/40 bg-slate-500/15 text-slate-200',
    dotClass: 'bg-slate-400',
  },
  'Income / Refund': {
    label: 'Income / Refund',
    chartColor: '#22c55e', // green-500
    badgeClass: 'border-green-400/40 bg-green-500/15 text-green-200',
    dotClass: 'bg-green-400',
  },
}

const CUSTOM_CATEGORY_PALETTE: Array<Omit<CategoryMeta, 'label'>> = [
  {
    chartColor: '#ec4899', // pink-500
    badgeClass: 'border-pink-400/40 bg-pink-500/15 text-pink-200',
    dotClass: 'bg-pink-400',
  },
  {
    chartColor: '#14b8a6', // teal-500
    badgeClass: 'border-teal-400/40 bg-teal-500/15 text-teal-200',
    dotClass: 'bg-teal-400',
  },
  {
    chartColor: '#6366f1', // indigo-500
    badgeClass: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    dotClass: 'bg-indigo-400',
  },
  {
    chartColor: '#f97316', // orange-500
    badgeClass: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
    dotClass: 'bg-orange-400',
  },
  {
    chartColor: '#84cc16', // lime-500
    badgeClass: 'border-lime-400/40 bg-lime-500/15 text-lime-200',
    dotClass: 'bg-lime-400',
  },
  {
    chartColor: '#38bdf8', // sky-400
    badgeClass: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
    dotClass: 'bg-sky-400',
  },
  {
    chartColor: '#d946ef', // fuchsia-500
    badgeClass: 'border-fuchsia-400/40 bg-fuchsia-500/15 text-fuchsia-200',
    dotClass: 'bg-fuchsia-400',
  },
  {
    chartColor: '#fb7185', // rose-400
    badgeClass: 'border-rose-400/40 bg-rose-500/15 text-rose-200',
    dotClass: 'bg-rose-400',
  },
]

function hashCategoryName(name: string): number {
  let hash = 0
  const lower = name.toLowerCase()
  for (let i = 0; i < lower.length; i++) {
    hash = (hash * 31 + lower.charCodeAt(i)) >>> 0
  }
  return hash
}

export function getAllExpenseCategories(customCategories: string[]): ExpenseCategory[] {
  const seen = new Set<string>(
    DEFAULT_EXPENSE_CATEGORIES.map((c) => c.toLowerCase()),
  )
  const merged: ExpenseCategory[] = [...DEFAULT_EXPENSE_CATEGORIES]
  for (const raw of customCategories) {
    const clean = raw.trim()
    if (!clean) continue
    const key = clean.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      merged.push(clean)
    }
  }
  return merged
}

export function getCategoryMeta(
  category: string,
  customCategories: string[] = [],
): CategoryMeta {
  const builtIn = CATEGORY_META[category]
  if (builtIn) return builtIn

  const customIndex = customCategories.findIndex(
    (c) => c.toLowerCase() === category.toLowerCase(),
  )
  const paletteIndex =
    customIndex >= 0
      ? customIndex % CUSTOM_CATEGORY_PALETTE.length
      : hashCategoryName(category) % CUSTOM_CATEGORY_PALETTE.length

  return {
    label: category,
    ...CUSTOM_CATEGORY_PALETTE[paletteIndex],
  }
}

export const DEFAULT_MERCHANT_RULES: MerchantRules = {
  'hari fuel station': 'Fuel & Travel',
}

export const DEFAULT_CATEGORY_BUDGETS: CategoryBudgets = {
  'Food & Snacks': 1500,
  'Fuel & Travel': 800,
  'Stationery & Books': 800,
  'Sports & Leisure': 600,
}

export function getMonthDaysInfo(isoMonth: string): {
  daysInMonth: number
  currentDay: number
  daysRemaining: number
} {
  const match = /^(\d{4})-(\d{2})$/.exec(isoMonth)
  const now = new Date()
  const year = match ? Number(match[1]) : now.getFullYear()
  const month = match ? Number(match[2]) : now.getMonth() + 1
  const daysInMonth = new Date(year, month, 0).getDate()
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth() + 1
  const currentDay = isCurrentMonth ? now.getDate() : daysInMonth
  const daysRemaining = isCurrentMonth ? Math.max(1, daysInMonth - currentDay + 1) : 1
  return { daysInMonth, currentDay, daysRemaining }
}

export function computeBudgetStatuses(
  transactions: Transaction[],
  budgets: CategoryBudgets,
  isoMonth: string,
): BudgetStatusItem[] {
  const { daysRemaining } = getMonthDaysInfo(isoMonth)
  const spentByCategory = new Map<string, number>()

  for (const tx of transactions) {
    if (tx.type !== 'expense' || tx.category === 'Udhaar') continue
    if (!tx.date.startsWith(isoMonth)) continue
    spentByCategory.set(
      tx.category,
      (spentByCategory.get(tx.category) ?? 0) + tx.amount,
    )
  }

  return Object.entries(budgets)
    .filter(([, limit]) => Number.isFinite(limit) && limit > 0)
    .map(([category, limit]) => {
      const spent = spentByCategory.get(category) ?? 0
      const percent = (spent / limit) * 100
      const remaining = limit - spent
      const level: BudgetStatusItem['level'] =
        percent >= 100 ? 'exceeded' : percent >= 80 ? 'approaching' : 'on-track'
      const dailyAllowance =
        remaining > 0 ? Math.floor(remaining / daysRemaining) : 0
      return {
        category,
        spent,
        limit,
        percent,
        remaining,
        dailyAllowance,
        level,
      }
    })
    .sort((a, b) => b.percent - a.percent)
}

export const SAMPLE_DAILY_NOTE =
  '8:30 AM spent 100 on tiffin, 8:45 AM 50 on pens and books, 10:30 AM 30 snacks, borrowed 500 from Nani, lent 200 to Hari, 100 at Hari Fuel Station, 100 veg manchuria, 20 ice cream'

export const SAMPLE_CSV = `date,time,description,amount,type,notes
2026-12-22,08:15,Morning Chai & Bun,40,expense,Near hostel gate
2026-12-22,13:20,Campus Stationery Xerox,65,expense,Lab record printouts
2026-12-22,17:45,Hari Fuel Station,250,expense,Petrol top-up
2026-12-22,19:00,Badminton Court Booking,180,expense,Split with roommates`

export function getTodayISO(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function getCurrentMonthISO(): string {
  return getTodayISO().slice(0, 7)
}

export function getCurrentTime24(): string {
  const now = new Date()
  const h = String(now.getHours()).padStart(2, '0')
  const m = String(now.getMinutes()).padStart(2, '0')
  return `${h}:${m}`
}

function shiftDateInCurrentMonth(daysAgo: number): string {
  const now = new Date()
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    Math.max(1, now.getDate() - daysAgo),
  )
  const y = target.getFullYear()
  const m = String(target.getMonth() + 1).padStart(2, '0')
  const d = String(target.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.abs(amount) : 0
  return `₹${safe.toLocaleString('en-IN', {
    maximumFractionDigits: safe % 1 === 0 ? 0 : 2,
  })}`
}

export function formatDisplayTime(time24: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time24.trim())
  if (!match) return time24
  const hour = Number(match[1])
  const minute = match[2]
  if (Number.isNaN(hour) || hour > 23) return time24
  const suffix = hour >= 12 ? 'PM' : 'AM'
  const hour12 = hour % 12 === 0 ? 12 : hour % 12
  return `${hour12}:${minute} ${suffix}`
}

export function formatDisplayDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate)
  if (!match) return isoDate
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
  return dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function formatDisplayMonth(isoMonth: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(isoMonth)
  if (!match) return isoMonth
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, 1)
  return dt.toLocaleDateString('en-IN', {
    month: 'long',
    year: 'numeric',
  })
}

export function createSeedTransactions(): Transaction[] {
  const today = getTodayISO()
  const d1 = shiftDateInCurrentMonth(1)
  const d2 = shiftDateInCurrentMonth(3)
  const d3 = shiftDateInCurrentMonth(5)
  const d4 = shiftDateInCurrentMonth(8)
  const d5 = shiftDateInCurrentMonth(11)

  const makeCreated = (date: string, time: string) => `${date}T${time}:00`

  return [
    {
      id: 'seed-1',
      date: today,
      time: '08:30',
      description: 'Tiffin (Idli & Dosa)',
      merchantKey: 'tiffin',
      amount: 100,
      type: 'expense',
      category: 'Food & Snacks',
      notes: 'Breakfast before morning lab',
      source: 'seed',
      createdAt: makeCreated(today, '08:30'),
    },
    {
      id: 'seed-2',
      date: today,
      time: '08:45',
      description: 'Pens and Books',
      merchantKey: 'pens and books',
      amount: 150,
      type: 'expense',
      category: 'Stationery & Books',
      notes: '2 gel pens + graph notebook',
      source: 'seed',
      createdAt: makeCreated(today, '08:45'),
    },
    {
      id: 'seed-3',
      date: today,
      time: '10:30',
      description: 'College Canteen Snacks',
      merchantKey: 'college canteen snacks',
      amount: 60,
      type: 'expense',
      category: 'Food & Snacks',
      notes: 'Samosa & chai during break',
      source: 'seed',
      createdAt: makeCreated(today, '10:30'),
    },
    {
      id: 'seed-4',
      date: today,
      time: '13:15',
      description: 'Hari Fuel Station',
      merchantKey: 'hari fuel station',
      amount: 300,
      type: 'expense',
      category: 'Fuel & Travel',
      notes: 'Bike petrol refill',
      source: 'seed',
      createdAt: makeCreated(today, '13:15'),
    },
    {
      id: 'seed-5',
      date: today,
      time: '16:20',
      description: 'Borrowed from Nani',
      merchantKey: 'nani',
      amount: 500,
      type: 'borrowed',
      category: 'Udhaar',
      person: 'Nani',
      notes: 'For semester exam fee',
      settled: false,
      source: 'seed',
      createdAt: makeCreated(today, '16:20'),
    },
    {
      id: 'seed-6',
      date: today,
      time: '18:00',
      description: 'Lent to Hari',
      merchantKey: 'hari',
      amount: 200,
      type: 'lent',
      category: 'Udhaar',
      person: 'Hari',
      notes: 'Paid his share at dinner',
      settled: false,
      source: 'seed',
      createdAt: makeCreated(today, '18:00'),
    },
    {
      id: 'seed-7',
      date: today,
      time: '19:30',
      description: 'Veg Manchuria',
      merchantKey: 'veg manchuria',
      amount: 100,
      type: 'expense',
      category: 'Food & Snacks',
      notes: 'Evening street food',
      source: 'seed',
      createdAt: makeCreated(today, '19:30'),
    },
    {
      id: 'seed-8',
      date: today,
      time: '20:05',
      description: 'Ice Cream',
      merchantKey: 'ice cream',
      amount: 40,
      type: 'expense',
      category: 'Food & Snacks',
      notes: '',
      source: 'seed',
      createdAt: makeCreated(today, '20:05'),
    },
    {
      id: 'seed-9',
      date: d1,
      time: '17:40',
      description: 'Badminton Turf & Shuttles',
      merchantKey: 'badminton turf',
      amount: 280,
      type: 'expense',
      category: 'Sports & Leisure',
      notes: 'Evening match with hostel friends',
      source: 'seed',
      createdAt: makeCreated(d1, '17:40'),
    },
    {
      id: 'seed-10',
      date: d1,
      time: '20:15',
      description: 'Lent to Karthik',
      merchantKey: 'karthik',
      amount: 350,
      type: 'lent',
      category: 'Udhaar',
      person: 'Karthik',
      notes: 'Movie ticket advance',
      settled: false,
      source: 'seed',
      createdAt: makeCreated(d1, '20:15'),
    },
    {
      id: 'seed-11',
      date: d2,
      time: '11:10',
      description: 'DSA Reference Book',
      merchantKey: 'dsa reference book',
      amount: 450,
      type: 'expense',
      category: 'Stationery & Books',
      notes: 'Second-hand copy from bookstore',
      source: 'seed',
      createdAt: makeCreated(d2, '11:10'),
    },
    {
      id: 'seed-12',
      date: d2,
      time: '14:30',
      description: 'Mobile Recharge & Cables',
      merchantKey: 'mobile recharge',
      amount: 299,
      type: 'expense',
      category: 'Miscellaneous',
      notes: 'Monthly 5G data pack',
      source: 'seed',
      createdAt: makeCreated(d2, '14:30'),
    },
    {
      id: 'seed-13',
      date: d3,
      time: '09:00',
      description: 'Hari Fuel Station',
      merchantKey: 'hari fuel station',
      amount: 420,
      type: 'expense',
      category: 'Fuel & Travel',
      notes: 'Full tank before weekend ride',
      source: 'seed',
      createdAt: makeCreated(d3, '09:00'),
    },
    {
      id: 'seed-14',
      date: d4,
      time: '19:45',
      description: 'Cinema Ticket',
      merchantKey: 'cinema ticket',
      amount: 220,
      type: 'expense',
      category: 'Sports & Leisure',
      notes: 'Weekend movie night',
      source: 'seed',
      createdAt: makeCreated(d4, '19:45'),
    },
    {
      id: 'seed-15',
      date: d5,
      time: '12:00',
      description: 'Borrowed from Nani',
      merchantKey: 'nani',
      amount: 250,
      type: 'borrowed',
      category: 'Udhaar',
      person: 'Nani',
      notes: 'Shared cab fare',
      settled: false,
      source: 'seed',
      createdAt: makeCreated(d5, '12:00'),
    },
  ]
}
