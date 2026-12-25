-- ============================================================================
-- LifeOS — Optional Migration: Clarify Miscellaneous & Transfer Metadata
-- ============================================================================
-- Run this in Supabase Dashboard -> SQL Editor to persist the new optional
-- clarification fields (safe to re-run, idempotent, preserves all existing rows).
-- Until this migration runs, LifeOS automatically falls back to syncing core
-- columns without breaking Cloud Sync.
-- ============================================================================

alter table public.money_transactions
  add column if not exists review_status text
    check (review_status is null or review_status in ('pending', 'clarified', 'skipped')),
  add column if not exists transaction_kind text
    check (transaction_kind is null or transaction_kind in (
      'expense',
      'lend',
      'borrow',
      'repayment_given',
      'repayment_received',
      'family_transfer',
      'self_transfer',
      'reimbursement',
      'income'
    )),
  add column if not exists counterparty_name text,
  add column if not exists linked_udhaar_id text,
  add column if not exists split_group_id text,
  add column if not exists clarification_note text;

-- Allow 'credit' transaction type alongside expense/borrowed/lent
do $$
declare
  c_name text;
begin
  select conname into c_name
  from pg_constraint
  where conrelid = 'public.money_transactions'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%type%expense%borrowed%lent%';

  if c_name is not null then
    execute format('alter table public.money_transactions drop constraint %I', c_name);
  end if;

  alter table public.money_transactions
    add constraint money_transactions_type_check
    check (type in ('expense', 'borrowed', 'lent', 'credit'));
exception
  when duplicate_object then
    null;
end $$;
