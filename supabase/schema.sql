-- Digital CV Builder: Supabase schema
-- Run this in the Supabase SQL Editor once.

-- Profiles
create table if not exists public.profiles (
  id uuid references auth.users on delete cascade primary key,
  full_name text not null default '',
  created_at timestamptz not null default now()
);

-- CVs (bilingual data is stored as JSONB in the `data` column)
create table if not exists public.cvs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users on delete cascade not null,
  title text not null default 'My CV',
  template text not null default 'modern', -- modern | professional | creative
  lang text not null default 'so',        -- so | en (currently edited language)
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists cvs_user_id_idx on public.cvs (user_id);

-- Row Level Security
alter table public.profiles enable row level security;
alter table public.cvs enable row level security;

-- Users can only access their own rows.
create policy "profiles select own" on public.profiles
  for select using (auth.uid() = id);
create policy "profiles insert own" on public.profiles
  for insert with check (auth.uid() = id);
create policy "profiles update own" on public.profiles
  for update using (auth.uid() = id);

create policy "cvs select own" on public.cvs
  for select using (auth.uid() = user_id);
create policy "cvs insert own" on public.cvs
  for insert with check (auth.uid() = user_id);
create policy "cvs update own" on public.cvs
  for update using (auth.uid() = user_id);
create policy "cvs delete own" on public.cvs
  for delete using (auth.uid() = user_id);
