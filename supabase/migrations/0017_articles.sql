-- Articles: news write-ups in Malay for Mastery Signal's members, drafted by
-- Claude from one wire story and HQ's data, with an AI illustration, then
-- read, edited and published by Asri in HQ. Mastery Signal reads published
-- ones through /api/articles.
--
-- body: { dek, sections: [{ heading, text }] }. image_url points at the
-- public article-images bucket. story_id is the wire story it came from.
-- Only the server (service role) reads and writes the table.

create table if not exists articles (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  category     text not null,
  title        text not null,
  body         jsonb not null,
  image_url    text,
  image_prompt text,
  image_alt    text,
  story_id     uuid references terminal_news (id) on delete set null,
  model        text,
  image_model  text,
  status       text not null default 'draft' check (status in ('draft', 'published')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz
);

create index if not exists articles_created_idx on articles (created_at desc);
create index if not exists articles_published_idx on articles (published_at desc) where status = 'published';

alter table articles enable row level security;

-- Public bucket for the illustrations: readable by anyone with the link,
-- written only by the server with the service role.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('article-images', 'article-images', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
