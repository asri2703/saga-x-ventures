-- Drafts prepared the moment a release lands, before Asri has made the call.
--
-- direction stops being required: a prepared draft has every section the
-- data can fill and no prediction at all, because the direction is a
-- judgement a person makes and the writer must never invent one.
--
-- prepared_for is the release instant the draft was written for. The
-- unique index on it is what makes the sweep safe to run repeatedly: a
-- second run over the same window writes nothing rather than a duplicate
-- article. Drafts Asri writes himself leave it null, and the partial index
-- lets any number of those exist.

alter table insights alter column direction drop not null;

alter table insights add column if not exists prepared_for timestamptz;

create unique index if not exists insights_prepared_idx
  on insights (topic, prepared_for)
  where prepared_for is not null;
