-- ============================================================================
-- LifeOS — Incremental Migration: Money AI Copilot (Custom Categories & Budgets)
-- ============================================================================
-- Safe & minimal migration. Contains ONLY the two new tables and RLS policies.
-- Does NOT modify or drop any existing tables or rows.
-- Run this script once in Supabase Dashboard -> SQL Editor.
-- ============================================================================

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
-- Custom Expense Categories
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
-- Monthly Category Budget Limits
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
