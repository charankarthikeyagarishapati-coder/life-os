-- ============================================================================
-- LifeOS — Studio Module Migration (Metadata Only — No Raw Video Blobs)
-- ============================================================================
-- Run this script once in Supabase Dashboard -> SQL Editor to enable Cloud Sync
-- for Studio (Smart Notes, Vlog metadata/thumbnails, Communication Coach, and
-- Mistake & Vocab Bank). Raw video blobs stay strictly on-device in IndexedDB.
-- Safe to re-run (idempotent).
-- ============================================================================

create table if not exists public.studio_notes (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled Note',
  content text not null default '',
  polished_content text,
  tags text[] not null default '{}',
  mood integer not null default 3 check (mood between 1 and 5),
  pinned boolean not null default false,
  source_vlog_id text,
  action_items_json jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.studio_notes enable row level security;
drop policy if exists "Users can manage own studio_notes" on public.studio_notes;
create policy "Users can manage own studio_notes"
  on public.studio_notes for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.studio_vlogs (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Daily Vlog',
  recorded_date text not null,
  duration_sec integer not null default 0,
  transcript text not null default '',
  analysis_json jsonb,
  thumbnails jsonb not null default '[]'::jsonb,
  comm_session_id text,
  mood integer not null default 3 check (mood between 1 and 5),
  english_score integer,
  storage_mode text not null default 'local_idb' check (storage_mode in ('local_idb', 'cloud')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.studio_vlogs enable row level security;
drop policy if exists "Users can manage own studio_vlogs" on public.studio_vlogs;
create policy "Users can manage own studio_vlogs"
  on public.studio_vlogs for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.communication_sessions (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_type text not null default 'practice' check (source_type in ('vlog', 'practice', 'text')),
  source_vlog_id text,
  topic text not null default '',
  transcript text not null default '',
  scores_json jsonb not null default '{}'::jsonb,
  feedback_json jsonb not null default '{}'::jsonb,
  wpm integer not null default 0,
  filler_count integer not null default 0,
  duration_sec integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.communication_sessions enable row level security;
drop policy if exists "Users can manage own communication_sessions" on public.communication_sessions;
create policy "Users can manage own communication_sessions"
  on public.communication_sessions for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create table if not exists public.studio_vocab_bank (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  item_type text not null default 'mistake' check (item_type in ('mistake', 'vocab')),
  original text not null default '',
  improved text not null default '',
  explanation text not null default '',
  telugu_tip text,
  example_sentence text not null default '',
  seen_count integer not null default 1,
  mastered boolean not null default false,
  review_stage integer not null default 0,
  next_review_date text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, id)
);

alter table public.studio_vocab_bank enable row level security;
drop policy if exists "Users can manage own studio_vocab_bank" on public.studio_vocab_bank;
create policy "Users can manage own studio_vocab_bank"
  on public.studio_vocab_bank for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
