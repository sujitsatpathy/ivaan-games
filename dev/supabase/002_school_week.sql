-- ─────────────────────────────────────────────────────────────
-- Ivaan's Learning Centre — family settings (school term & week)
-- Run once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run again.
-- The Parent Dashboard writes the current school term/week here;
-- Ivaan's iPad reads it to show "this week's" lessons.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.family_settings (
    user_id     uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
    data        jsonb       not null default '{}'::jsonb,
    updated_at  timestamptz not null default now()
);

alter table public.family_settings enable row level security;

drop policy if exists "settings: read own"   on public.family_settings;
drop policy if exists "settings: insert own" on public.family_settings;
drop policy if exists "settings: update own" on public.family_settings;

create policy "settings: read own"   on public.family_settings for select to authenticated using      (user_id = (select auth.uid()));
create policy "settings: insert own" on public.family_settings for insert to authenticated with check (user_id = (select auth.uid()));
create policy "settings: update own" on public.family_settings for update to authenticated using      (user_id = (select auth.uid()))
                                                                                            with check (user_id = (select auth.uid()));

revoke all on public.family_settings from anon;
grant select, insert, update on public.family_settings to authenticated;

notify pgrst, 'reload schema';
