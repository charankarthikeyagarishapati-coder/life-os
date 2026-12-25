import { supabase } from '../lib/supabase'
import type {
  CategoryBudgets,
  ExpenseCategory,
  MerchantRules,
  ReviewStatus,
  Transaction,
  TransactionCategory,
  TransactionKind,
  TransactionSource,
  TransactionType,
} from '../types/money'
import type {
  PlannerState,
  PlannerTask,
  RoutineBlock,
  TaskCategory,
  TaskPriority,
} from '../types/planner'
import type {
  DailyHabitLog,
  ProductivityLogsMap,
  SportIntensity,
} from '../types/productivity'
import type { Course, RevisionCard, SubjectTag, TutorStep } from '../types/tutor'
import { deduplicateTransactions } from '../utils/moneyCalculations'
import { moneyStorage } from './moneyStorage'
import { plannerStorage } from './plannerStorage'
import { productivityStorage } from './productivityStorage'
import { type SyncSlice, withSuppressSync } from './syncBus'
import { tutorStorage } from './tutorStorage'
import {
  PLANNER_META_ROW_KEY,
  workspaceMetaStorage,
  type WorkspaceMetaState,
} from './workspaceMetaStorage'

// Helper to delete rows in Supabase that are no longer present locally
async function deleteRemovedIds(
  table: string,
  userId: string,
  idColumn: string,
  keepIds: string[],
) {
  if (!supabase) return
  const { data, error } = await supabase
    .from(table)
    .select(idColumn)
    .eq('user_id', userId)
  if (error || !data) return

  const keepSet = new Set(keepIds)
  const toDelete = (data as unknown as Array<Record<string, string>>)
    .map((row) => row[idColumn])
    .filter((id) => Boolean(id) && !keepSet.has(id))

  if (toDelete.length > 0) {
    const { error: delError } = await supabase
      .from(table)
      .delete()
      .eq('user_id', userId)
      .in(idColumn, toDelete)
    if (delError) throw delError
  }
}

// ---------------------------------------------------------------------------
// PUSH HELPERS (localStorage -> Supabase)
// ---------------------------------------------------------------------------

function isUnknownColumnError(err: unknown): boolean {
  const e = err as { code?: string; message?: string; details?: string } | null
  const text = `${e?.code ?? ''} ${e?.message ?? ''} ${e?.details ?? ''}`.toLowerCase()
  return (
    text.includes('42703') ||
    text.includes('pgrst204') ||
    text.includes('could not find the') ||
    text.includes('does not exist')
  )
}

export async function pushMoneyTransactions(
  userId: string,
  transactions: Transaction[],
): Promise<void> {
  if (!supabase) return
  const coreRows = transactions.map((tx) => ({
    id: tx.id,
    user_id: userId,
    date: tx.date,
    time: tx.time,
    description: tx.description,
    merchant_key: tx.merchantKey,
    amount: tx.amount,
    type: tx.type,
    category: tx.category,
    person: tx.person ?? null,
    notes: tx.notes ?? '',
    settled: tx.settled ?? null,
    source: tx.source,
    created_at: tx.createdAt || new Date().toISOString(),
  }))

  const extendedRows = transactions.map((tx, i) => ({
    ...coreRows[i],
    review_status: tx.reviewStatus ?? null,
    transaction_kind: tx.transactionKind ?? null,
    counterparty_name: tx.counterpartyName ?? null,
    linked_udhaar_id: tx.linkedUdhaarId ?? null,
    split_group_id: tx.splitGroupId ?? null,
    clarification_note: tx.clarificationNote ?? null,
  }))

  if (extendedRows.length > 0) {
    const { error } = await supabase
      .from('money_transactions')
      .upsert(extendedRows, { onConflict: 'user_id,id' })
    if (error) {
      if (isUnknownColumnError(error)) {
        console.warn(
          '[LifeOS Sync] Extended clarification columns not yet migrated — syncing core fields. Run supabase_migration_clarify_misc.sql in Supabase SQL Editor.',
        )
        const { error: fallbackErr } = await supabase
          .from('money_transactions')
          .upsert(coreRows, { onConflict: 'user_id,id' })
        if (fallbackErr) throw fallbackErr
      } else {
        throw error
      }
    }
  }
  await deleteRemovedIds(
    'money_transactions',
    userId,
    'id',
    transactions.map((t) => t.id),
  )
}

export async function pushMerchantRules(
  userId: string,
  rules: MerchantRules,
): Promise<void> {
  if (!supabase) return
  const entries = Object.entries(rules)
  if (entries.length > 0) {
    const rows = entries.map(([merchantKey, category]) => ({
      user_id: userId,
      merchant_key: merchantKey,
      category,
    }))
    const { error } = await supabase
      .from('money_merchant_rules')
      .upsert(rows, { onConflict: 'user_id,merchant_key' })
    if (error) throw error
  }
  await deleteRemovedIds(
    'money_merchant_rules',
    userId,
    'merchant_key',
    entries.map(([key]) => key),
  )
}

export async function pushTutorCourses(
  userId: string,
  courses: Course[],
  activeCourseId: string,
): Promise<void> {
  if (!supabase) return
  if (courses.length > 0) {
    const rows = courses.map((course) => ({
      id: course.id,
      user_id: userId,
      topic: course.topic,
      subject: course.subject,
      description: course.description,
      active_step_id: course.activeStepId,
      steps: course.steps,
      is_active_course: course.id === activeCourseId,
      created_at: course.createdAt || new Date().toISOString(),
      updated_at: course.updatedAt || new Date().toISOString(),
    }))
    const { error } = await supabase
      .from('tutor_courses')
      .upsert(rows, { onConflict: 'user_id,id' })
    if (error) throw error
  }
  await deleteRemovedIds(
    'tutor_courses',
    userId,
    'id',
    courses.map((c) => c.id),
  )
}

export async function pushRevisionCards(
  userId: string,
  cards: RevisionCard[],
): Promise<void> {
  if (!supabase) return
  if (cards.length > 0) {
    const rows = cards.map((card) => ({
      id: card.id,
      user_id: userId,
      course_id: card.courseId ?? null,
      step_id: card.stepId ?? null,
      topic: card.topic,
      step_title: card.stepTitle,
      subject: card.subject,
      takeaways: card.takeaways,
      formulas: card.formulas,
      personal_note: card.personalNote,
      source: card.source,
      saved_at: card.savedAt || new Date().toISOString(),
    }))
    const { error } = await supabase
      .from('tutor_revision_cards')
      .upsert(rows, { onConflict: 'user_id,id' })
    if (error) throw error
  }
  await deleteRemovedIds(
    'tutor_revision_cards',
    userId,
    'id',
    cards.map((c) => c.id),
  )
}

export async function pushPlannerState(
  userId: string,
  state: PlannerState,
): Promise<void> {
  if (!supabase) return
  if (state.tasks.length > 0) {
    const taskRows = state.tasks.map((task) => ({
      id: task.id,
      user_id: userId,
      date: task.date,
      title: task.title,
      time_slot: task.timeSlot,
      category: task.category,
      priority: task.priority,
      is_top3: task.isTop3,
      completed: task.completed,
      created_at: task.createdAt || new Date().toISOString(),
    }))
    const { error } = await supabase
      .from('planner_tasks')
      .upsert(taskRows, { onConflict: 'user_id,id' })
    if (error) throw error
  }
  await deleteRemovedIds(
    'planner_tasks',
    userId,
    'id',
    state.tasks.map((t) => t.id),
  )

  const routineEntries = Object.entries(state.routinesByDate)
  const metaRow = {
    user_id: userId,
    date: PLANNER_META_ROW_KEY,
    blocks: [workspaceMetaStorage.load()],
  }
  const routineRows = [
    ...routineEntries.map(([date, blocks]) => ({
      user_id: userId,
      date,
      blocks,
    })),
    metaRow,
  ]
  const { error: routineUpsertErr } = await supabase
    .from('planner_routines')
    .upsert(routineRows, { onConflict: 'user_id,date' })
  if (routineUpsertErr) throw routineUpsertErr
}

export async function pushHabitLogs(
  userId: string,
  logs: ProductivityLogsMap,
): Promise<void> {
  if (!supabase) return
  const entries = Object.values(logs)
  if (entries.length === 0) return

  const rows = entries.map((log) => ({
    user_id: userId,
    date: log.date,
    jogging_completed: log.jogging.completed,
    jogging_duration_min: log.jogging.durationMin,
    jogging_distance_km: log.jogging.distanceKm,
    badminton_completed: log.badminton.completed,
    badminton_duration_min: log.badminton.durationMin,
    badminton_intensity: log.badminton.intensity,
    water_ml: log.waterMl,
    sleep_hours: log.sleepHours,
    focus_score: log.focusScore,
  }))

  const { error } = await supabase
    .from('productivity_habit_logs')
    .upsert(rows, { onConflict: 'user_id,date' })
  if (error) throw error
}

export async function pushCustomCategories(
  userId: string,
  categories: string[],
): Promise<void> {
  if (!supabase) return
  const clean = categories.map((c) => c.trim()).filter(Boolean)
  if (clean.length > 0) {
    const rows = clean.map((name) => ({ user_id: userId, name }))
    const { error } = await supabase
      .from('money_custom_categories')
      .upsert(rows, { onConflict: 'user_id,name' })
    if (error) throw error
  }
  await deleteRemovedIds('money_custom_categories', userId, 'name', clean)
}

export async function pushCategoryBudgets(
  userId: string,
  budgets: CategoryBudgets,
): Promise<void> {
  if (!supabase) return
  const entries = Object.entries(budgets).filter(
    ([, limit]) => Number.isFinite(limit) && limit > 0,
  )
  if (entries.length > 0) {
    const rows = entries.map(([category, monthlyLimit]) => ({
      user_id: userId,
      category,
      monthly_limit: monthlyLimit,
    }))
    const { error } = await supabase
      .from('money_category_budgets')
      .upsert(rows, { onConflict: 'user_id,category' })
    if (error) throw error
  }
  await deleteRemovedIds(
    'money_category_budgets',
    userId,
    'category',
    entries.map(([category]) => category),
  )
}

export async function pushSlice(userId: string, slice: SyncSlice): Promise<void> {
  switch (slice) {
    case 'money-transactions':
      await pushMoneyTransactions(userId, moneyStorage.loadTransactions())
      return
    case 'money-rules':
      await pushMerchantRules(userId, moneyStorage.loadMerchantRules())
      return
    case 'money-custom-categories':
      await pushCustomCategories(userId, moneyStorage.loadCustomCategories())
      return
    case 'money-budgets':
      await pushCategoryBudgets(userId, moneyStorage.loadCategoryBudgets())
      return
    case 'tutor-courses': {
      const courses = tutorStorage.loadCourses()
      const activeId = tutorStorage.loadActiveCourseId(courses)
      await pushTutorCourses(userId, courses, activeId)
      return
    }
    case 'tutor-vault':
      await pushRevisionCards(userId, tutorStorage.loadRevisionCards())
      return
    case 'planner':
      await pushPlannerState(userId, plannerStorage.loadState())
      return
    case 'productivity':
      await pushHabitLogs(userId, productivityStorage.loadLogs())
      return
  }
}

// ---------------------------------------------------------------------------
// HYDRATE OR AUTO-MIGRATE ON SIGN-IN
// ---------------------------------------------------------------------------

export interface HydrateResult {
  migratedTables: number
  pulledTables: number
}

export async function hydrateOrMigrateAll(userId: string): Promise<HydrateResult> {
  if (!supabase) return { migratedTables: 0, pulledTables: 0 }

  let migratedTables = 0
  let pulledTables = 0

  // 1. Money Manager — Transactions
  const { data: txRows, error: txErr } = await supabase
    .from('money_transactions')
    .select('*')
    .eq('user_id', userId)
  if (txErr) throw txErr

  if (txRows && txRows.length > 0) {
    const mapped: Transaction[] = txRows.map((row) => ({
      id: String(row.id),
      date: String(row.date),
      time: String(row.time),
      description: String(row.description),
      merchantKey: String(row.merchant_key ?? ''),
      amount: Number(row.amount),
      type: row.type as TransactionType,
      category: row.category as TransactionCategory,
      person: row.person ? String(row.person) : undefined,
      notes: String(row.notes ?? ''),
      settled: row.settled === null ? undefined : Boolean(row.settled),
      source: (row.source as TransactionSource) ?? 'manual',
      createdAt: String(row.created_at),
      reviewStatus: row.review_status
        ? (row.review_status as ReviewStatus)
        : undefined,
      transactionKind: row.transaction_kind
        ? (row.transaction_kind as TransactionKind)
        : undefined,
      counterpartyName: row.counterparty_name
        ? String(row.counterparty_name)
        : undefined,
      linkedUdhaarId: row.linked_udhaar_id
        ? String(row.linked_udhaar_id)
        : undefined,
      splitGroupId: row.split_group_id
        ? String(row.split_group_id)
        : undefined,
      clarificationNote: row.clarification_note
        ? String(row.clarification_note)
        : undefined,
    }))
    const { unique } = deduplicateTransactions(mapped)
    withSuppressSync(() => moneyStorage.saveTransactions(unique))
    if (unique.length !== mapped.length) {
      await pushMoneyTransactions(userId, unique)
    }
    pulledTables += 1
  } else {
    const localTxs = moneyStorage.loadTransactions()
    if (localTxs.length > 0) {
      await pushMoneyTransactions(userId, localTxs)
      migratedTables += 1
    }
  }

  // 2. Money Manager — Merchant Rules
  const { data: ruleRows, error: ruleErr } = await supabase
    .from('money_merchant_rules')
    .select('*')
    .eq('user_id', userId)
  if (ruleErr) throw ruleErr

  if (ruleRows && ruleRows.length > 0) {
    const rules: MerchantRules = {}
    for (const row of ruleRows) {
      rules[String(row.merchant_key)] = row.category as ExpenseCategory
    }
    withSuppressSync(() => moneyStorage.saveMerchantRules(rules))
    pulledTables += 1
  } else {
    const localRules = moneyStorage.loadMerchantRules()
    if (Object.keys(localRules).length > 0) {
      await pushMerchantRules(userId, localRules)
      migratedTables += 1
    }
  }

  // 2b. Money Manager — Custom Categories (gracefully skipped if migration not yet run)
  const { data: customCatRows, error: customCatErr } = await supabase
    .from('money_custom_categories')
    .select('*')
    .eq('user_id', userId)
  if (!customCatErr) {
    if (customCatRows && customCatRows.length > 0) {
      const names = customCatRows.map((row) => String(row.name)).filter(Boolean)
      withSuppressSync(() => moneyStorage.saveCustomCategories(names))
      pulledTables += 1
    } else {
      const localCats = moneyStorage.loadCustomCategories()
      if (localCats.length > 0) {
        await pushCustomCategories(userId, localCats)
        migratedTables += 1
      }
    }
  }

  // 2c. Money Manager — Monthly Category Budgets (gracefully skipped if migration not yet run)
  const { data: budgetRows, error: budgetErr } = await supabase
    .from('money_category_budgets')
    .select('*')
    .eq('user_id', userId)
  if (!budgetErr) {
    if (budgetRows && budgetRows.length > 0) {
      const budgets: CategoryBudgets = {}
      for (const row of budgetRows) {
        const val = Number(row.monthly_limit)
        if (Number.isFinite(val) && val > 0) {
          budgets[String(row.category)] = val
        }
      }
      withSuppressSync(() => moneyStorage.saveCategoryBudgets(budgets))
      pulledTables += 1
    } else {
      const localBudgets = moneyStorage.loadCategoryBudgets()
      if (Object.keys(localBudgets).length > 0) {
        await pushCategoryBudgets(userId, localBudgets)
        migratedTables += 1
      }
    }
  }

  // 3. Academic Tutor — Courses
  const { data: courseRows, error: courseErr } = await supabase
    .from('tutor_courses')
    .select('*')
    .eq('user_id', userId)
  if (courseErr) throw courseErr

  if (courseRows && courseRows.length > 0) {
    const courses: Course[] = courseRows.map((row) => ({
      id: String(row.id),
      topic: String(row.topic),
      subject: row.subject as SubjectTag,
      description: String(row.description ?? ''),
      activeStepId: String(row.active_step_id ?? ''),
      steps: Array.isArray(row.steps) ? (row.steps as TutorStep[]) : [],
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
    }))
    const activeRow = courseRows.find((r) => r.is_active_course)
    const activeId = activeRow ? String(activeRow.id) : courses[0]?.id ?? ''
    withSuppressSync(() => {
      tutorStorage.saveCourses(courses)
      tutorStorage.saveActiveCourseId(activeId)
    })
    pulledTables += 1
  } else {
    const localCourses = tutorStorage.loadCourses()
    const localActiveId = tutorStorage.loadActiveCourseId(localCourses)
    if (localCourses.length > 0) {
      await pushTutorCourses(userId, localCourses, localActiveId)
      migratedTables += 1
    }
  }

  // 4. Academic Tutor — Revision Vault
  const { data: vaultRows, error: vaultErr } = await supabase
    .from('tutor_revision_cards')
    .select('*')
    .eq('user_id', userId)
  if (vaultErr) throw vaultErr

  if (vaultRows && vaultRows.length > 0) {
    const cards: RevisionCard[] = vaultRows.map((row) => ({
      id: String(row.id),
      courseId: row.course_id ? String(row.course_id) : undefined,
      stepId: row.step_id ? String(row.step_id) : undefined,
      topic: String(row.topic),
      stepTitle: String(row.step_title),
      subject: row.subject as SubjectTag,
      takeaways: Array.isArray(row.takeaways) ? (row.takeaways as string[]) : [],
      formulas: Array.isArray(row.formulas) ? (row.formulas as string[]) : [],
      personalNote: String(row.personal_note ?? ''),
      source: row.source === 'manual' ? 'manual' : 'mastered',
      savedAt: String(row.saved_at),
    }))
    withSuppressSync(() => tutorStorage.saveRevisionCards(cards))
    pulledTables += 1
  } else {
    const localCards = tutorStorage.loadRevisionCards()
    if (localCards.length > 0) {
      await pushRevisionCards(userId, localCards)
      migratedTables += 1
    }
  }

  // 5. Day Planner — Tasks & Routines
  const [{ data: taskRows, error: taskErr }, { data: routineRows, error: routineErr }] =
    await Promise.all([
      supabase.from('planner_tasks').select('*').eq('user_id', userId),
      supabase.from('planner_routines').select('*').eq('user_id', userId),
    ])
  if (taskErr) throw taskErr
  if (routineErr) throw routineErr

  const hasCloudPlanner =
    (taskRows && taskRows.length > 0) || (routineRows && routineRows.length > 0)

  if (hasCloudPlanner) {
    const tasks: PlannerTask[] = (taskRows ?? []).map((row) => ({
      id: String(row.id),
      date: String(row.date),
      title: String(row.title),
      timeSlot: String(row.time_slot ?? 'Anytime'),
      category: row.category as TaskCategory,
      priority: row.priority as TaskPriority,
      isTop3: Boolean(row.is_top3),
      completed: Boolean(row.completed),
      createdAt: String(row.created_at),
    }))
    const routinesByDate: Record<string, RoutineBlock[]> = {}
    for (const row of routineRows ?? []) {
      const rowDate = String(row.date)
      if (rowDate === PLANNER_META_ROW_KEY) {
        const metaPayload = Array.isArray(row.blocks)
          ? (row.blocks[0] as Partial<WorkspaceMetaState> | undefined)
          : undefined
        if (metaPayload && typeof metaPayload === 'object') {
          const fallback = workspaceMetaStorage.load()
          withSuppressSync(() =>
            workspaceMetaStorage.save({
              ...fallback,
              ...metaPayload,
            }),
          )
        }
        continue
      }
      routinesByDate[rowDate] = Array.isArray(row.blocks)
        ? (row.blocks as RoutineBlock[])
        : []
    }
    withSuppressSync(() => plannerStorage.saveState({ tasks, routinesByDate }))
    pulledTables += 1
  } else {
    const localPlanner = plannerStorage.loadState()
    if (
      localPlanner.tasks.length > 0 ||
      Object.keys(localPlanner.routinesByDate).length > 0
    ) {
      await pushPlannerState(userId, localPlanner)
      migratedTables += 1
    }
  }

  // 6. Self Productivity — Habit Logs
  const { data: logRows, error: logErr } = await supabase
    .from('productivity_habit_logs')
    .select('*')
    .eq('user_id', userId)
  if (logErr) throw logErr

  if (logRows && logRows.length > 0) {
    const logs: ProductivityLogsMap = {}
    for (const row of logRows) {
      const date = String(row.date)
      const log: DailyHabitLog = {
        date,
        jogging: {
          completed: Boolean(row.jogging_completed),
          durationMin: Number(row.jogging_duration_min ?? 0),
          distanceKm: Number(row.jogging_distance_km ?? 0),
        },
        badminton: {
          completed: Boolean(row.badminton_completed),
          durationMin: Number(row.badminton_duration_min ?? 0),
          intensity: (row.badminton_intensity as SportIntensity) ?? 'Moderate',
        },
        waterMl: Number(row.water_ml ?? 0),
        sleepHours: Number(row.sleep_hours ?? 7),
        focusScore: Number(row.focus_score ?? 3),
      }
      logs[date] = log
    }
    withSuppressSync(() => productivityStorage.saveLogs(logs))
    pulledTables += 1
  } else {
    const localLogs = productivityStorage.loadLogs()
    if (Object.keys(localLogs).length > 0) {
      await pushHabitLogs(userId, localLogs)
      migratedTables += 1
    }
  }

  return { migratedTables, pulledTables }
}
