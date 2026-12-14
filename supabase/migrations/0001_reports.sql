-- KL Transit Map: rider reports. Run once in the Supabase SQL editor.
-- Phones may read `reports` (no identities in it). Everything else is server-only.

create extension if not exists pgcrypto;

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  station_id text,                      -- null only for line-wide official posts
  line_id text,
  kind text not null check (kind in ('packed','delayed','closed','normal','other')),
  note text check (note is null or char_length(note) <= 140),
  source text not null default 'rider' check (source in ('rider','official')),
  source_url text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  status text not null default 'unconfirmed' check (status in ('unconfirmed','confirmed','cleared','hidden')),
  still_count int not null default 0,
  cleared_count int not null default 0,
  flag_count int not null default 0
);
create index if not exists reports_recent on public.reports (created_at desc);
create index if not exists reports_station on public.reports (station_id, kind, last_seen_at desc);

-- Who contributed to a report: hashed device and IP only. Never readable by phones.
create table if not exists public.report_devices (
  report_id uuid not null references public.reports(id) on delete cascade,
  station_id text not null default '',
  device_hash text not null,
  ip_hash text not null,
  at timestamptz not null default now(),
  reporter boolean not null default false
);
create index if not exists report_devices_device on public.report_devices (device_hash, at desc);
create index if not exists report_devices_ip on public.report_devices (ip_hash, at desc);

create table if not exists public.votes (
  report_id uuid not null references public.reports(id) on delete cascade,
  device_hash text not null,
  ip_hash text not null default '',
  vote text not null check (vote in ('still','cleared','flag')),
  created_at timestamptz not null default now(),
  unique (report_id, device_hash, vote)
);
create index if not exists votes_ip on public.votes (ip_hash, created_at desc);

create table if not exists public.meta (key text primary key, value text);

-- Newer Supabase projects don't grant table access automatically: phones may read reports only;
-- the server (service role) may do everything.
grant usage on schema public to anon, authenticated, service_role;
grant select on public.reports to anon, authenticated;
grant all on public.reports, public.report_devices, public.votes, public.meta to service_role;

alter table public.reports enable row level security;
alter table public.report_devices enable row level security;
alter table public.votes enable row level security;
alter table public.meta enable row level security;

drop policy if exists "recent reports are public" on public.reports;
create policy "recent reports are public" on public.reports
  for select to anon, authenticated
  using (created_at > now() - interval '24 hours');
-- No policies on report_devices, votes or meta: only the server (service role) can touch them.

-- Hidden reports stay readable (their note is wiped) so open phones receive the change and drop them.
-- Live updates to phones.
do $$ begin
  alter publication supabase_realtime add table public.reports;
exception when duplicate_object then null; end $$;
