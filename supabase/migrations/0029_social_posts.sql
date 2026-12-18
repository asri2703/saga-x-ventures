-- One row per article per Buffer channel: HQ posts each published article
-- to social itself (src/lib/social/buffer.ts). The row is claimed before
-- Buffer is called, so the primary key is what stops a second post when an
-- article is published again or two runs race. status: pending, posted,
-- failed. detail carries Buffer's own words for the desk.

create table if not exists social_posts (
  kind           text not null check (kind in ('article')),
  content_id     uuid not null,
  channel_id     text not null,
  status         text not null default 'pending' check (status in ('pending', 'posted', 'failed')),
  detail         text,
  buffer_post_id text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  primary key (kind, content_id, channel_id)
);

create index if not exists social_posts_updated_idx on social_posts (updated_at desc);

-- Service role only, like every other table here.
alter table social_posts enable row level security;
