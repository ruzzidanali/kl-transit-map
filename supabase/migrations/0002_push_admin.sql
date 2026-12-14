-- KL Transit Map v3: moderation (and, below, push alerts). Run once in the Supabase SQL editor, after 0001.

-- Moderator hides stick: later votes can't bring a report back.
alter table public.reports add column if not exists moderated boolean not null default false;

-- Wrong admin passwords, per hashed network address (5 per 15 minutes). Server-only.
create table if not exists public.admin_attempts (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists admin_attempts_ip on public.admin_attempts (ip_hash, at desc);
alter table public.admin_attempts enable row level security;
grant all on public.admin_attempts to service_role;

-- Push alerts. One row per phone that turned alerts on; deleted when alerts are turned off,
-- when the push service says the phone is gone, or after 30 days unused. Server-only.
create table if not exists public.push_subscriptions (
  endpoint text primary key check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  stations text[] not null default '{}',
  lines text[] not null default '{}',
  quiet_from int check (quiet_from between 0 and 1439),
  quiet_to int check (quiet_to between 0 and 1439),
  lang text not null default 'en' check (lang in ('en','ms')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  sent_times jsonb not null default '[]'
);
create index if not exists push_stations on public.push_subscriptions using gin (stations);
create index if not exists push_lines on public.push_subscriptions using gin (lines);
create index if not exists push_last_seen on public.push_subscriptions (last_seen_at);

-- New alert sign-ups per hashed network address (flood limit). Server-only, trimmed daily.
create table if not exists public.push_ip_log (
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists push_ip_log_ip on public.push_ip_log (ip_hash, at desc);

-- Each report is pushed at most once.
alter table public.reports add column if not exists pushed_at timestamptz;

alter table public.push_subscriptions enable row level security;
alter table public.push_ip_log enable row level security;
grant all on public.push_subscriptions, public.push_ip_log to service_role;
