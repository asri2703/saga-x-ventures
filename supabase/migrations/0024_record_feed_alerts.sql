-- Which accounts the owner has already been told are quiet.
--
-- The watchdog runs hourly and the outage it watches for lasts days, so
-- without a memory it would send the same email twenty-four times a day
-- and be filtered within a week. One row per account means one email when
-- the feed stops and one when it comes back.
--
-- A row says "the owner has been told": it is written after the email is
-- sent, never before, so a send that failed leaves no row and the next run
-- tries again. The absence of a row is the retry.
--
-- `alerted_at` is not read by the rule — the rule only asks whether a row
-- exists — but it is what answers "how long has this been down?" when the
-- owner comes back to it, and it is the only place that is recorded.
create table if not exists record_feed_alerts (
  login      bigint      primary key,
  alerted_at timestamptz not null default now()
);

-- Service-role only: the watchdog writes this and nothing else reads it.
-- Left without a policy, so no anon or authenticated request can see which
-- accounts are down — which is a fact about the business, not the record.
alter table record_feed_alerts enable row level security;

notify pgrst, 'reload schema';
