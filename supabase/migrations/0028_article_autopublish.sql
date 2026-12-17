-- Auto-publish for articles, and pictures that are not AI.
--
-- The morning job (0022) writes one draft a day before seven and stops
-- there. Asri asked for articles to go out every day without waiting on him:
-- 8 AM (the morning draft), 8 PM (a fresh one) and one more after NFP, CPI
-- or FOMC, at most three a day. Each runs the checks in
-- src/lib/articles/checks.ts and is published only when every check passes
-- and the switch below is on.
--
-- The switch is OFF until Asri turns it on at the desk. A missing row, a
-- missing table or a read error all count as off: the job fails closed.
-- ARTICLE_AUTOPUBLISH_OFF=1 in Vercel stops it regardless of this table.

create table if not exists content_settings (
  id                  smallint primary key default 1 check (id = 1),
  article_autopublish boolean  not null default false,
  -- At most this many auto-published articles per Malaysian day.
  article_daily_cap   smallint not null default 3 check (article_daily_cap between 1 and 3),
  -- Brands an auto-published article is sent to. Empty: every brand whose
  -- plan includes Articles.
  article_brand_ids   uuid[]   not null default '{}',
  updated_at          timestamptz not null default now()
);

insert into content_settings (id) values (1) on conflict (id) do nothing;

-- One row per run, whatever happened, so the desk can show why a day's
-- article did or did not go out.
create table if not exists autopublish_log (
  id         bigserial primary key,
  ran_at     timestamptz not null default now(),
  day        date not null,
  slot       text not null check (slot in ('morning', 'evening', 'data')),
  article_id uuid references articles (id) on delete set null,
  outcome    text not null check (outcome in ('published', 'held', 'skipped', 'failed')),
  reasons    text[] not null default '{}'
);

create index if not exists autopublish_log_day_idx on autopublish_log (day desc, ran_at desc);
create index if not exists autopublish_log_article_idx on autopublish_log (article_id) where outcome = 'published';

-- One published article per slot per day, whatever two runs racing do.
create unique index if not exists autopublish_log_slot_idx
  on autopublish_log (day, slot) where outcome = 'published';

-- Gold's 15-minute closes from the MT5 terminal (mt5/SagaGoldPrices.mq5),
-- for the chart drawn on each article. Two weeks are kept.
create table if not exists gold_prices (
  symbol text not null,
  t      timestamptz not null,
  c      numeric(12, 3) not null,
  primary key (symbol, t)
);

-- Pictures: 'chart' is a chart or card HQ draws itself.
alter table articles drop constraint if exists articles_image_source_check;
alter table articles add constraint articles_image_source_check
  check (image_source in ('ai', 'upload', 'unsplash', 'pexels', 'wikimedia', 'chart'));
alter table insights drop constraint if exists insights_image_source_check;
alter table insights add constraint insights_image_source_check
  check (image_source in ('ai', 'upload', 'unsplash', 'pexels', 'wikimedia', 'chart'));

-- Service role only, like every other table here.
alter table content_settings enable row level security;
alter table autopublish_log enable row level security;
alter table gold_prices enable row level security;
