create extension if not exists pgcrypto;

create table if not exists public.waitlist (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  name text,
  interest text not null,
  source text default 'artex_landing_page',
  created_at timestamptz default now()
);

alter table public.waitlist enable row level security;

drop policy if exists "waitlist anonymous inserts" on public.waitlist;

create policy "waitlist anonymous inserts"
on public.waitlist
for insert
to anon
with check (true);
