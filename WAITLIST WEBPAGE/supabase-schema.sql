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

-- Public, privacy-safe signup count. Returns only the total row count, never
-- any email or row data, so the landing page can show real social proof and a
-- real queue position without a SELECT policy that would expose addresses.
create or replace function public.waitlist_count()
returns bigint
language sql
security definer
set search_path = public
as $$
  select count(*) from public.waitlist;
$$;

grant execute on function public.waitlist_count() to anon;
