-- ============================================================================
-- LifeOS — Supabase Schema & Strict Row Level Security (RLS)
-- ============================================================================
-- Run this entire script once in your Supabase Dashboard -> SQL Editor.
-- Safe to re-run (idempotent).
-- Matches all 4 LifeOS modules:
--   1. Money Manager     (money_transactions, money_merchant_rules)
--   2. Academic Tutor    (tutor_courses, tutor_revision_cards)
--   3. Day Planner       (planner_tasks, planner_routines)
--   4. Self Productivity (productivity_habit_logs)
-- ============================================================================

-- Helper trigger to keep updated_at fresh automatically
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 1. MONEY MANAGER — Transactions (includes Udhaar Borrowed / Lent entries)
-- ----------------------------------------------------------------------------
create table if not exists public.money_transactions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  time text not null default '00:00',
  description text not null,
  merchant_key text not null default '',
  amount numeric(12, 2) not null check (amount >= 0),
  type text not null check (type in ('expense', 'borrowed', 'lent')),
  category text not null,
  person text,
  notes text not null default '',
  settled boolean,
  source text not null default 'manual' check (source in ('note', 'csv', 'manual', 'seed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_money_tx_user_date
  on public.money_transactions (user_id, date desc);

alter table public.money_transactions enable row level security;

drop policy if exists "Users can read own money_transactions" on public.money_transactions;
create policy "Users can read own money_transactions"
  on public.money_transactions for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own money_transactions" on public.money_transactions;
create policy "Users can insert own money_transactions"
  on public.money_transactions for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own money_transactions" on public.money_transactions;
create policy "Users can update own money_transactions"
  on public.money_transactions for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own money_transactions" on public.money_transactions;
create policy "Users can delete own money_transactions"
  on public.money_transactions for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_money_transactions_updated_at on public.money_transactions;
create trigger trg_money_transactions_updated_at
  before update on public.money_transactions
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. MONEY MANAGER — Auto-Learn Merchant Rules
-- ----------------------------------------------------------------------------
create table if not exists public.money_merchant_rules (
  user_id uuid not null references auth.users(id) on delete cascade,
  merchant_key text not null,
  category text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, merchant_key)
);

alter table public.money_merchant_rules enable row level security;

drop policy if exists "Users can read own money_merchant_rules" on public.money_merchant_rules;
create policy "Users can read own money_merchant_rules"
  on public.money_merchant_rules for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own money_merchant_rules" on public.money_merchant_rules;
create policy "Users can insert own money_merchant_rules"
  on public.money_merchant_rules for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own money_merchant_rules" on public.money_merchant_rules;
create policy "Users can update own money_merchant_rules"
  on public.money_merchant_rules for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own money_merchant_rules" on public.money_merchant_rules;
create policy "Users can delete own money_merchant_rules"
  on public.money_merchant_rules for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_money_merchant_rules_updated_at on public.money_merchant_rules;
create trigger trg_money_merchant_rules_updated_at
  before update on public.money_merchant_rules
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. ACADEMIC TUTOR — Courses, Prerequisite Steps, Chat History & Progress
-- ----------------------------------------------------------------------------
create table if not exists public.tutor_courses (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  topic text not null,
  subject text not null,
  description text not null default '',
  active_step_id text not null default '',
  steps jsonb not null default '[]'::jsonb,
  is_active_course boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.tutor_courses enable row level security;

drop policy if exists "Users can read own tutor_courses" on public.tutor_courses;
create policy "Users can read own tutor_courses"
  on public.tutor_courses for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own tutor_courses" on public.tutor_courses;
create policy "Users can insert own tutor_courses"
  on public.tutor_courses for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own tutor_courses" on public.tutor_courses;
create policy "Users can update own tutor_courses"
  on public.tutor_courses for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own tutor_courses" on public.tutor_courses;
create policy "Users can delete own tutor_courses"
  on public.tutor_courses for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_tutor_courses_updated_at on public.tutor_courses;
create trigger trg_tutor_courses_updated_at
  before update on public.tutor_courses
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. ACADEMIC TUTOR — Revision Vault Cards
-- ----------------------------------------------------------------------------
create table if not exists public.tutor_revision_cards (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  course_id text,
  step_id text,
  topic text not null,
  step_title text not null,
  subject text not null,
  takeaways jsonb not null default '[]'::jsonb,
  formulas jsonb not null default '[]'::jsonb,
  personal_note text not null default '',
  source text not null default 'mastered' check (source in ('mastered', 'manual')),
  saved_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.tutor_revision_cards enable row level security;

drop policy if exists "Users can read own tutor_revision_cards" on public.tutor_revision_cards;
create policy "Users can read own tutor_revision_cards"
  on public.tutor_revision_cards for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own tutor_revision_cards" on public.tutor_revision_cards;
create policy "Users can insert own tutor_revision_cards"
  on public.tutor_revision_cards for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own tutor_revision_cards" on public.tutor_revision_cards;
create policy "Users can update own tutor_revision_cards"
  on public.tutor_revision_cards for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own tutor_revision_cards" on public.tutor_revision_cards;
create policy "Users can delete own tutor_revision_cards"
  on public.tutor_revision_cards for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_tutor_revision_cards_updated_at on public.tutor_revision_cards;
create trigger trg_tutor_revision_cards_updated_at
  before update on public.tutor_revision_cards
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 5. DAY PLANNER — Tasks (includes Top 3 Priorities)
-- ----------------------------------------------------------------------------
create table if not exists public.planner_tasks (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  title text not null,
  time_slot text not null default 'Anytime',
  category text not null,
  priority text not null check (priority in ('High', 'Medium', 'Low')),
  is_top3 boolean not null default false,
  completed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

create index if not exists idx_planner_tasks_user_date
  on public.planner_tasks (user_id, date);

alter table public.planner_tasks enable row level security;

drop policy if exists "Users can read own planner_tasks" on public.planner_tasks;
create policy "Users can read own planner_tasks"
  on public.planner_tasks for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own planner_tasks" on public.planner_tasks;
create policy "Users can insert own planner_tasks"
  on public.planner_tasks for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own planner_tasks" on public.planner_tasks;
create policy "Users can update own planner_tasks"
  on public.planner_tasks for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own planner_tasks" on public.planner_tasks;
create policy "Users can delete own planner_tasks"
  on public.planner_tasks for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_planner_tasks_updated_at on public.planner_tasks;
create trigger trg_planner_tasks_updated_at
  before update on public.planner_tasks
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. DAY PLANNER — Daily Routine Blocks (per date)
-- ----------------------------------------------------------------------------
create table if not exists public.planner_routines (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  blocks jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.planner_routines enable row level security;

drop policy if exists "Users can read own planner_routines" on public.planner_routines;
create policy "Users can read own planner_routines"
  on public.planner_routines for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own planner_routines" on public.planner_routines;
create policy "Users can insert own planner_routines"
  on public.planner_routines for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own planner_routines" on public.planner_routines;
create policy "Users can update own planner_routines"
  on public.planner_routines for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own planner_routines" on public.planner_routines;
create policy "Users can delete own planner_routines"
  on public.planner_routines for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_planner_routines_updated_at on public.planner_routines;
create trigger trg_planner_routines_updated_at
  before update on public.planner_routines
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. SELF PRODUCTIVITY — Daily Habit Logs
-- ----------------------------------------------------------------------------
create table if not exists public.productivity_habit_logs (
  user_id uuid not null references auth.users(id) on delete cascade,
  date text not null,
  jogging_completed boolean not null default false,
  jogging_duration_min integer not null default 0,
  jogging_distance_km numeric(6, 2) not null default 0,
  badminton_completed boolean not null default false,
  badminton_duration_min integer not null default 0,
  badminton_intensity text not null default 'Moderate' check (badminton_intensity in ('Light', 'Moderate', 'Intense')),
  water_ml integer not null default 0,
  sleep_hours numeric(4, 1) not null default 7.0,
  focus_score integer not null default 3 check (focus_score between 1 and 5),
  updated_at timestamptz not null default now(),
  primary key (user_id, date)
);

alter table public.productivity_habit_logs enable row level security;

drop policy if exists "Users can read own productivity_habit_logs" on public.productivity_habit_logs;
create policy "Users can read own productivity_habit_logs"
  on public.productivity_habit_logs for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own productivity_habit_logs" on public.productivity_habit_logs;
create policy "Users can insert own productivity_habit_logs"
  on public.productivity_habit_logs for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own productivity_habit_logs" on public.productivity_habit_logs;
create policy "Users can update own productivity_habit_logs"
  on public.productivity_habit_logs for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own productivity_habit_logs" on public.productivity_habit_logs;
create policy "Users can delete own productivity_habit_logs"
  on public.productivity_habit_logs for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_productivity_habit_logs_updated_at on public.productivity_habit_logs;
create trigger trg_productivity_habit_logs_updated_at
  before update on public.productivity_habit_logs
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 8. MONEY MANAGER — Custom Expense Categories
-- ----------------------------------------------------------------------------
create table if not exists public.money_custom_categories (
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, name)
);

alter table public.money_custom_categories enable row level security;

drop policy if exists "Users can read own money_custom_categories" on public.money_custom_categories;
create policy "Users can read own money_custom_categories"
  on public.money_custom_categories for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own money_custom_categories" on public.money_custom_categories;
create policy "Users can insert own money_custom_categories"
  on public.money_custom_categories for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own money_custom_categories" on public.money_custom_categories;
create policy "Users can update own money_custom_categories"
  on public.money_custom_categories for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own money_custom_categories" on public.money_custom_categories;
create policy "Users can delete own money_custom_categories"
  on public.money_custom_categories for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_money_custom_categories_updated_at on public.money_custom_categories;
create trigger trg_money_custom_categories_updated_at
  before update on public.money_custom_categories
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 9. MONEY MANAGER — Monthly Category Budget Limits
-- ----------------------------------------------------------------------------
create table if not exists public.money_category_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  monthly_limit numeric(12, 2) not null check (monthly_limit > 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, category)
);

alter table public.money_category_budgets enable row level security;

drop policy if exists "Users can read own money_category_budgets" on public.money_category_budgets;
create policy "Users can read own money_category_budgets"
  on public.money_category_budgets for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own money_category_budgets" on public.money_category_budgets;
create policy "Users can insert own money_category_budgets"
  on public.money_category_budgets for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own money_category_budgets" on public.money_category_budgets;
create policy "Users can update own money_category_budgets"
  on public.money_category_budgets for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own money_category_budgets" on public.money_category_budgets;
create policy "Users can delete own money_category_budgets"
  on public.money_category_budgets for delete
  using (auth.uid() = user_id);

drop trigger if exists trg_money_category_budgets_updated_at on public.money_category_budgets;
create trigger trg_money_category_budgets_updated_at
  before update on public.money_category_budgets
  for each row execute function public.set_updated_at();
