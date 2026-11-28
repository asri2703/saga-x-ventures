-- Pictures for articles and insights come from three places now: drawn by
-- AI, uploaded by Asri, or picked from a free photo library (Unsplash,
-- Pexels, Wikimedia Commons). image_source says which; image_credit and
-- image_link carry the photographer credit the libraries ask for.
-- Insights get the same picture columns articles already had.

alter table articles
  add column if not exists image_source text check (image_source in ('ai', 'upload', 'unsplash', 'pexels', 'wikimedia')),
  add column if not exists image_credit text,
  add column if not exists image_link   text;

update articles set image_source = 'ai' where image_url is not null and image_source is null;

alter table insights
  add column if not exists image_url    text,
  add column if not exists image_prompt text,
  add column if not exists image_alt    text,
  add column if not exists image_model  text,
  add column if not exists image_source text check (image_source in ('ai', 'upload', 'unsplash', 'pexels', 'wikimedia')),
  add column if not exists image_credit text,
  add column if not exists image_link   text;
