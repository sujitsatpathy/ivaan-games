-- ─────────────────────────────────────────────────────────────
-- Ivaan's Learning Centre — progress tracking
-- Run this once in Supabase: SQL Editor → New query → paste → Run.
-- Safe to run again (it skips anything that already exists).
-- ─────────────────────────────────────────────────────────────

-- One row per question answered on Ivaan's iPad.
create table if not exists public.answers (
    id              bigint generated always as identity primary key,
    client_id       text        not null unique,          -- generated on the iPad; stops duplicates on retry
    user_id         uuid        not null default auth.uid() references auth.users (id) on delete cascade,
    child           text        not null default 'Ivaan',
    device          text,
    answered_at     timestamptz not null,
    local_date      date        not null,                 -- UK calendar day the answer was given
    game            text        not null,                 -- e.g. daily-quest, addition, flags
    topic           text,                                 -- e.g. "Maths: clocks", "Words: opposites"
    category        text,
    question        text,
    chosen          text,
    correct_answer  text,
    is_correct      boolean     not null,
    seconds         numeric(6,1),                         -- time taken to answer
    rematch         boolean     not null default false,   -- a retry from the mistake bank
    created_at      timestamptz not null default now()
);
create index if not exists answers_user_time_idx on public.answers (user_id, answered_at desc);

-- Latest snapshot of the iPad's saved progress (streak, word wallet, belts …).
create table if not exists public.progress_state (
    user_id     uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
    child       text        not null default 'Ivaan',
    device      text,
    data        jsonb       not null,
    updated_at  timestamptz not null default now()
);

-- Row-level security: a signed-in account can only ever see and write its own rows.
-- Nobody without the account's email and password can read anything.
alter table public.answers        enable row level security;
alter table public.progress_state enable row level security;

drop policy if exists "answers: read own"    on public.answers;
drop policy if exists "answers: insert own"  on public.answers;
drop policy if exists "state: read own"      on public.progress_state;
drop policy if exists "state: insert own"    on public.progress_state;
drop policy if exists "state: update own"    on public.progress_state;

create policy "answers: read own"   on public.answers        for select to authenticated using      (user_id = (select auth.uid()));
create policy "answers: insert own" on public.answers        for insert to authenticated with check (user_id = (select auth.uid()));
create policy "state: read own"     on public.progress_state for select to authenticated using      (user_id = (select auth.uid()));
create policy "state: insert own"   on public.progress_state for insert to authenticated with check (user_id = (select auth.uid()));
create policy "state: update own"   on public.progress_state for update to authenticated using      (user_id = (select auth.uid()))
                                                                                          with check (user_id = (select auth.uid()));

-- Signed-in users get only the access the policies above allow; anonymous visitors get none.
revoke all on public.answers, public.progress_state from anon;
grant select, insert         on public.answers        to authenticated;
grant select, insert, update on public.progress_state to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Handy queries for later (optional) — run in the SQL editor:
--
-- Accuracy by topic, last 30 days:
--   select topic, count(*) attempts, round(100.0 * avg(is_correct::int)) pct
--   from answers where answered_at > now() - interval '30 days'
--   group by topic order by pct;
--
-- Questions per day:
--   select local_date, count(*) from answers group by 1 order by 1 desc;
-- ─────────────────────────────────────────────────────────────
