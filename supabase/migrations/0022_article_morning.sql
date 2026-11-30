-- The morning article: one draft a day, written from the wire before Asri
-- is awake.
--
-- prepared_for is the Malaysian day the draft was written for. It is the
-- whole guard: the unique index means a second run on the same day writes
-- nothing rather than a second article, and a rerun after a failure is safe.
-- Articles Asri asks for himself leave it null, and the partial index lets
-- any number of those exist on the same day.
--
-- Nothing here publishes anything. The draft waits on the desk exactly as a
-- hand-made one does: a wire story can be wrong or move on within the hour,
-- and an article that has already reached every brand cannot be taken back.

alter table articles add column if not exists prepared_for date;

create unique index if not exists articles_prepared_idx
  on articles (prepared_for)
  where prepared_for is not null;
