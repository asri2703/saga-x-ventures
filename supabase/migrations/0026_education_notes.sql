-- Asri's rough notes behind a guide.
--
-- A guide is his knowledge, so the model is never asked to invent one: it is
-- given a title and these notes and turns them into prose. Keeping the notes
-- on the row rather than throwing them away after the draft means a guide can
-- be redrafted later — when the first draft reads badly, or when he adds a
-- point he forgot — without him typing the points again.
--
-- They are never published. No API route selects this column.
alter table education add column if not exists notes text;

comment on column education.notes is
  'Asri''s rough points, the source material for the AI draft. Never published.';

notify pgrst, 'reload schema';
