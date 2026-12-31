-- Morocco Running Radar. Paste into Supabase → SQL Editor → Run. Safe to re-run.
create table if not exists public.events (
  id text primary key,
  data jsonb not null check (data ? 'name' and data ? 'city' and data ? 'distances'),
  name text generated always as (data->>'name') stored,
  date text generated always as (data->>'date') stored,
  city text generated always as (data->>'city') stored,
  updated_at timestamptz not null default now()
);
create index if not exists events_date_idx on public.events (date);
create index if not exists events_city_idx on public.events (city);
create table if not exists public.event_sources (
  url text primary key,
  event_id text references public.events(id) on delete cascade,
  facts jsonb, checked_at timestamptz not null default now()
);
create table if not exists public.event_changes (
  id text primary key,
  event_id text not null references public.events(id) on delete cascade,
  kind text not null check (kind in ('new','registration','date','price','medal','cancelled','distance','change')),
  message text not null, date text not null
);
create index if not exists event_changes_date_idx on public.event_changes (date desc);
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text, timezone text not null default 'Africa/Casablanca',
  settings jsonb not null default '{}', custom_events jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
-- favorites, registration status and completed results: one row per user and race
create table if not exists public.user_races (
  user_id uuid not null references auth.users(id) on delete cascade,
  event_id text not null,
  favorite boolean not null default false, favorited_at timestamptz,
  stage text not null default 'discovering' check (stage in ('discovering','favorited','pending','registered','upcoming','completed','missed')),
  notes text, result jsonb check (result is null or ((result->>'km')::numeric > 0 and (result->>'seconds')::numeric > 0)),
  updated_at timestamptz not null default now(),
  primary key (user_id, event_id)
);
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  keys jsonb not null, created_at timestamptz not null default now()
);
create table if not exists public.notification_log (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null, channel text not null check (channel in ('push','email')),
  sent_at timestamptz not null default now(),
  primary key (user_id, key, channel)
);
-- Achievements are calculated from completed results, so they cannot drift or be wrong.

alter table public.events enable row level security;
alter table public.event_sources enable row level security;
alter table public.event_changes enable row level security;
alter table public.profiles enable row level security;
alter table public.user_races enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;

drop policy if exists read_events on public.events;
create policy read_events on public.events for select using (true);
drop policy if exists read_changes on public.event_changes;
create policy read_changes on public.event_changes for select using (true);
drop policy if exists own_profile on public.profiles;
create policy own_profile on public.profiles for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists own_races on public.user_races;
create policy own_races on public.user_races for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists own_push on public.push_subscriptions;
create policy own_push on public.push_subscriptions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists own_log on public.notification_log;
create policy own_log on public.notification_log for select using (auth.uid() = user_id);

grant usage on schema public to anon, authenticated, service_role;
grant select on public.events, public.event_changes to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.user_races, public.push_subscriptions to authenticated;
grant select on public.notification_log to authenticated;
grant all on all tables in schema public to service_role;
