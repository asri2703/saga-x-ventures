-- A caption Asri writes for social, carried to every brand that was sent the
-- piece and posted by the brand verbatim. Null means the brand builds its own
-- from the title and the summary, which is what it did before this column.
alter table articles add column if not exists social_caption text;
alter table insights add column if not exists social_caption text;

comment on column articles.social_caption is
  'Optional caption for a brand to post on social. Posted verbatim, so it must name nobody - see src/lib/white-label.ts.';
comment on column insights.social_caption is
  'Optional caption for a brand to post on social. Posted verbatim, so it must name nobody - see src/lib/white-label.ts.';
