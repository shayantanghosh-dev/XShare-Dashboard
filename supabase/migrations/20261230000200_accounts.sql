-- ============================================================================
--  xShare — accounts / profile / resume builder / ATS checker
--  Run this ONCE in: Supabase Dashboard → SQL Editor → New query → Run.
--  Safe to re-run: every statement is guarded with IF NOT EXISTS / drop-create.
-- ============================================================================

-- ── PROFILES ────────────────────────────────────────────────────────────────
--  One row per user. id == auth.users.id.
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  headline    text,
  email       text,
  phone       text,
  location    text,
  links       jsonb   default '{}'::jsonb,   -- { github, linkedin, portfolio }
  skills      text[]  default '{}',
  education   jsonb   default '[]'::jsonb,    -- [{ school, degree, field, start, end, grade }]
  bio         text,
  updated_at  timestamptz default now()
);

alter table public.profiles enable row level security;

drop policy if exists "profiles_select" on public.profiles;
drop policy if exists "profiles_insert" on public.profiles;
drop policy if exists "profiles_update" on public.profiles;
create policy "profiles_select" on public.profiles for select using (auth.uid() = id);
create policy "profiles_insert" on public.profiles for insert with check (auth.uid() = id);
create policy "profiles_update" on public.profiles for update using (auth.uid() = id);


-- ── RESUMES ─────────────────────────────────────────────────────────────────
--  Many per user. `data` holds the full structured resume JSON.
create table if not exists public.resumes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Untitled Resume',
  data        jsonb not null default '{}'::jsonb,
  template    text  default 'ats-classic',
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create index if not exists resumes_user_id_idx on public.resumes(user_id);

alter table public.resumes enable row level security;

drop policy if exists "resumes_all" on public.resumes;
create policy "resumes_all" on public.resumes for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ── ATS REPORTS ─────────────────────────────────────────────────────────────
--  History of ATS checks. resume_id is null for one-off uploads.
create table if not exists public.ats_reports (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null references auth.users(id) on delete cascade,
  resume_id       uuid references public.resumes(id) on delete set null,
  source          text not null default 'upload',   -- 'built' | 'upload'
  label           text,                             -- e.g. file name or resume title
  score           int  not null,
  breakdown       jsonb not null default '{}'::jsonb,
  job_description  text,
  created_at      timestamptz default now()
);

create index if not exists ats_reports_user_id_idx on public.ats_reports(user_id);

alter table public.ats_reports enable row level security;

drop policy if exists "ats_all" on public.ats_reports;
create policy "ats_all" on public.ats_reports for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ── SAVED ITEMS ─────────────────────────────────────────────────────────────
--  User-scoped bookmarks. Composite PK (type,id) avoids cross-table id clashes.
create table if not exists public.saved_items (
  user_id     uuid not null references auth.users(id) on delete cascade,
  item_type   text not null,   -- 'hackathon' | 'internship' | 'job' | 'scholarship'
  item_id     text not null,
  created_at  timestamptz default now(),
  primary key (user_id, item_type, item_id)
);

alter table public.saved_items enable row level security;

drop policy if exists "saved_all" on public.saved_items;
create policy "saved_all" on public.saved_items for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);


-- ============================================================================
--  EXISTING OPPORTUNITY TABLES — authenticated read access
--  The app now loads these as a logged-in (authenticated) user instead of anon.
--  If browsing breaks after enabling the login wall, it's because the existing
--  SELECT policies only granted the `anon` role. Uncomment + run the block below
--  to grant authenticated reads (adjust table list if yours differ).
-- ============================================================================
-- do $$
-- declare t text;
-- begin
--   foreach t in array array['hackathons','internships','scholarships','jobs','tech_news']
--   loop
--     execute format('alter table public.%I enable row level security;', t);
--     execute format('drop policy if exists "auth_read_%1$s" on public.%1$I;', t);
--     execute format('create policy "auth_read_%1$s" on public.%1$I for select to authenticated using (true);', t);
--   end loop;
-- end $$;
