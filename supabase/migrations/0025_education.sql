-- Education: guides that teach one thing properly and stay true.
--
-- The third content kind at HQ. Articles are news and stale in a day;
-- insights are the call on a market and members only. A guide is free,
-- public, and still correct in a year — which is why nothing here is
-- ordered by date.
--
-- Nothing drafts a guide. The daily article pipeline exists because the wire
-- produces news every day; a guide is Asri's own knowledge, and a job that
-- "helped" would only produce filler. There is no story_id and no model
-- column for the body.
--
-- topic names a slug from TOPICS in src/lib/education/topics.ts and is
-- deliberately NOT constrained here: the topics are a list in code, so
-- adding one must not need a migration. A row naming a topic that is no
-- longer in that list is dropped from the page rather than shown loose.
--
-- sort_order is the teaching order within a topic. created_at only breaks a
-- tie. Only the server (service role) reads and writes; row level security
-- stays on with no policies, like every other table here.

create table if not exists education (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique,
  topic         text not null,
  sort_order    integer not null default 0,
  title         text not null,
  body          jsonb not null,

  -- Pictures, written by src/lib/pictures/store.ts exactly as for the other
  -- two kinds: uploaded, drawn by AI, or hotlinked from a photo library.
  image_url     text,
  image_prompt  text,
  image_alt     text,
  image_model   text,
  image_source  text,
  image_credit  text,
  image_link    text,

  -- The Malay version, through the same pipeline articles and insights use,
  -- so hasMalay() in src/lib/brands/present.ts reads a guide unchanged.
  title_ms      text,
  body_ms       jsonb,
  image_alt_ms  text,
  ms_status     text check (ms_status in ('pending', 'ready', 'stale', 'failed')),
  ms_updated_at timestamptz,

  status        text not null default 'draft' check (status in ('draft', 'published')),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  published_at  timestamptz
);

-- The desk lists by topic and position; the public page reads the published
-- ones the same way.
create index if not exists education_topic_idx on education (topic, sort_order, created_at);
create index if not exists education_published_idx on education (published_at desc) where status = 'published';

-- Service role only, like every other table here. Left without a policy, so
-- no anon or authenticated request can read a draft guide before Asri
-- publishes it; the public page reads through the server.
alter table education enable row level security;

comment on table education is
  'Free public teaching guides, written by Asri at the HQ desk. Grouped by topic, ordered by sort_order, never by date. Syndicated to licensed brands through publications.';

-- A guide can be sent to a brand, like an article or an insight. Without
-- this the Publish control would be refused by the database at the moment
-- Asri taps it.
alter table publications drop constraint if exists publications_kind_check;
alter table publications add constraint publications_kind_check
  check (kind in ('article', 'insight', 'education'));

notify pgrst, 'reload schema';
