-- HQ admin and the brand API.
--
-- 1. admin_login_codes: the six-digit codes emailed to the admin. Only a
--    hash is stored; a code works once, for ten minutes, for five tries.
-- 2. brands, brand_keys: Asri's clients and his own brands. Each brand gets
--    API keys (only a SHA-256 hash is stored; the key is shown once), the
--    features it may read, its languages and the date its access ends.
-- 3. api_usage, api_minute: calls per brand per day and endpoint, and a
--    per-minute counter for the rate limit, both bumped by api_hit().
-- 4. Malay versions of articles and insights, and a cache of Malay briefs
--    for the wire.
--
-- Only the server (service role) touches any of it; row level security is
-- on with no policies.

create table if not exists admin_login_codes (
  id          uuid primary key default gen_random_uuid(),
  email       text not null,
  code_hash   text not null,
  attempts    int not null default 0,
  expires_at  timestamptz not null,
  used_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists admin_login_codes_email_idx on admin_login_codes (email, created_at desc);
alter table admin_login_codes enable row level security;

create table if not exists brands (
  id               uuid primary key default gen_random_uuid(),
  name             text not null,
  slug             text not null unique,
  contact_email    text,
  website          text,
  languages        text[] not null default '{en}',
  features         text[] not null default '{articles}',
  active           boolean not null default true,
  expires_on       date,
  rate_per_minute  int not null default 60 check (rate_per_minute between 1 and 6000),
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table brands enable row level security;

create table if not exists brand_keys (
  id            uuid primary key default gen_random_uuid(),
  brand_id      uuid not null references brands (id) on delete cascade,
  label         text,
  prefix        text not null,
  key_hash      text not null unique,
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
create index if not exists brand_keys_brand_idx on brand_keys (brand_id);
alter table brand_keys enable row level security;

create table if not exists api_usage (
  brand_id  uuid not null references brands (id) on delete cascade,
  day       date not null,
  endpoint  text not null,
  calls     int not null default 0,
  primary key (brand_id, day, endpoint)
);
alter table api_usage enable row level security;

create table if not exists api_minute (
  brand_id  uuid not null references brands (id) on delete cascade,
  minute    timestamptz not null,
  calls     int not null default 0,
  primary key (brand_id, minute)
);
alter table api_minute enable row level security;

-- Counts one call: the day's total for the endpoint (Malaysia's calendar
-- day) and this minute's total for the brand, which it returns for the rate
-- limit. Old minutes are dropped as it goes.
create or replace function api_hit(p_brand uuid, p_endpoint text)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  insert into api_usage (brand_id, day, endpoint, calls)
  values (p_brand, (now() at time zone 'Asia/Kuala_Lumpur')::date, p_endpoint, 1)
  on conflict (brand_id, day, endpoint) do update set calls = api_usage.calls + 1;

  insert into api_minute (brand_id, minute, calls)
  values (p_brand, date_trunc('minute', now()), 1)
  on conflict (brand_id, minute) do update set calls = api_minute.calls + 1
  returning calls into n;

  delete from api_minute where brand_id = p_brand and minute < now() - interval '10 minutes';
  return n;
end;
$$;
revoke all on function api_hit(uuid, text) from public, anon, authenticated;

-- Malay versions. ms_status: pending while being translated, ready,
-- stale when the English was edited after the Malay was made, or failed
-- (Asri can run it again).
alter table articles
  add column if not exists title_ms      text,
  add column if not exists body_ms       jsonb,
  add column if not exists image_alt_ms  text,
  add column if not exists ms_status     text check (ms_status in ('pending', 'ready', 'stale', 'failed')),
  add column if not exists ms_updated_at timestamptz;

alter table insights
  add column if not exists title_ms      text,
  add column if not exists body_ms       jsonb,
  add column if not exists image_alt_ms  text,
  add column if not exists ms_status     text check (ms_status in ('pending', 'ready', 'stale', 'failed')),
  add column if not exists ms_updated_at timestamptz;

-- The wire's briefs in Malay, made on first request from a Malay brand.
alter table terminal_news add column if not exists brief_ms jsonb;
