-- SentinelAI application database (Supabase / Postgres).
-- Mirrors the local SQLite table in src/sentinel/api/db.py, plus per-user ownership.
-- Holds analysis history only. The dataset, models and experiments are NOT stored here.
-- Not applied anywhere yet: apply only after the owner approves a SentinelAI Supabase project.

create table if not exists public.analyses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at  timestamptz not null default now(),
  input_kind  text not null check (input_kind in ('paste', 'upload', 'dataset_window')),
  filename    text,
  n_lines     integer not null check (n_lines > 0),
  n_windows   integer not null check (n_windows > 0),
  verdict     text not null check (verdict in ('benign', 'malicious', 'insufficient_evidence')),
  analyzer    text not null,
  mode        text not null check (mode in ('demo', 'model')),
  result      jsonb not null
);

create index if not exists analyses_user_created_idx on public.analyses (user_id, created_at desc);

-- Row-level security: every user sees and changes only their own analyses.
alter table public.analyses enable row level security;

create policy "analyses_select_own" on public.analyses
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "analyses_insert_own" on public.analyses
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "analyses_delete_own" on public.analyses
  for delete to authenticated using ((select auth.uid()) = user_id);
-- No update policy: analyses are immutable records.
