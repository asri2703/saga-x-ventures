# Syndication to brands — design

**Date:** 1 December 2026
**Owner:** Asri Zulzali
**Repos:** `asri2703/saga-x-ventures` (HQ), `masterysignal/masterysignal` (the first brand)

## Intent

HQ writes gold and FX coverage — articles from the wire, insights with a call
on gold, both in English and Malay, both illustrated. Brands pay for that
coverage. Today HQ can write it and serve it over `/api/v1`, but nothing
decides *which brand gets what*, no brand actually calls the API, and a piece
syndicated to several sites has no home of its own.

This design closes the first two gaps: Asri picks the brands when he
publishes, and brands keep their own copy of what they were sent. The third —
a shared public home for a syndicated piece — was ruled out by the thing the
clients are actually buying: the coverage has to look like theirs, so nothing
in it may point back at Saga X.

## Why now

The morning article lands daily from 1 December and the insight sweep writes
on every release. Pieces are piling up with nowhere to go. Mastery already has
`/insights`, its own table, its own admin — all hand-fed.

## Mastery goes first

Mastery is Asri's own brand, so it is where this is proved. Every part of the
flow — picking brands, the cursor, a withdrawal travelling, a piece rendering
on a client site — is exercised there before a paying client is connected. A
mistake at Mastery costs Asri an afternoon; the same mistake at a client costs
the client's trust in a product they bought precisely to look like their own.

## Goals

- Asri picks the brands at the moment he publishes, with sensible defaults.
- A brand's API answer contains only what was sent to that brand.
- A brand can go on serving its pages when HQ is down.
- Nothing a brand publishes names Saga X or leads back to it.
- Mastery's own hand-written insights are never touched by any of this.

## Non-goals

- Brands editing HQ's text. A brand takes a piece or it does not.
- Brand-specific rewrites of the same story. One text, many sites.
- Members-only gating decided by HQ. Each brand decides who may read.
- Automatic publishing of anything, anywhere. Every piece still waits for Asri.

## Anti-goals

Things that would make this a failure even if it works:

- A brand showing a piece Asri unpublished. Removal must travel.
- A sync overwriting something a brand wrote by hand.
- HQ needing a code change to add the next brand.

## Constraints

- The repo is public. No keys, no brand secrets in source or tests.
- HQ and Mastery use **different Supabase projects**. The boundary between
  them is the API; there is no shared database and never will be.
- `src/lib/__tests__/claims.test.ts` forbids win-rate, guaranteed-profit and
  return-projection claims on the public site. The new public archive is
  inside its scope.
- **White label.** A client pays so the coverage reads as its own. Nothing
  HQ sends may carry Saga X's name, byline or a link back: no `rel=canonical`
  to Saga X, no credit line, no Saga X domain in an image URL. The risk
  disclaimer and the AI note already in the payload are brand-neutral, and
  must stay that way. Pictures sit on a Supabase bucket host that names
  nobody; copying them into a brand's own bucket is available if a client
  wants even that cut.
- Brand keys are server-side only. No CORS, so no brand may call the API from
  a browser.

## Approaches considered

**A — brand pulls live on every render.** Mastery's page calls HQ on each
request (ISR 60s), stores nothing. Least code, instant publishing. Rejected:
HQ down means the brand's page is empty, and Mastery's existing table and
admin become dead weight.

**B — HQ pushes on publish.** HQ posts each piece into every brand's endpoint
when Asri publishes. Fastest arrival. Rejected as the main path: every new
brand must build a receiver, retries and ordering become HQ's problem, and a
failed push leaves a brand quietly behind forever.

**C — brand pulls on a schedule and keeps a copy. (Chosen.)** Each brand runs
a cron that asks HQ "what changed since X?", upserts what it gets, and drops
what HQ says was withdrawn. The brand's pages read its own table. A missed run
heals on the next one; HQ stays ignorant of brand internals; a new brand needs
a key, not a code change in HQ.

Arrival is delayed by up to the sync interval (15 minutes). For the few times
that matters, HQ gets a **Sync now** button that calls the brand's own sync URL.

## The shape

```
HQ                                            Brand (Mastery, and the rest)
  draft → Asri picks brands → Publish
  publications(content, brand, sent/removed)
  GET /api/v1/en/articles?since=…       ←───   cron every 15 min
  GET /api/v1/en/insights?since=…              upsert into its own table
  nothing names Saga X                         pages read that table
  images on an anonymous bucket          ───→  <img src="…supabase.co/…">
```

## Part 1 — HQ: who gets what

**Table `publications`** (migration 0023):

```sql
create table publications (
  kind       text not null check (kind in ('article', 'insight')),
  content_id uuid not null,
  brand_id   uuid not null references brands (id) on delete cascade,
  sent_at    timestamptz not null default now(),
  removed_at timestamptz,
  primary key (kind, content_id, brand_id)
);
create index publications_brand_idx on publications (brand_id, sent_at desc);
```

A row is never deleted when Asri withdraws a piece: `removed_at` is set, so
the next sync can tell a brand to drop it. A row is deleted only when the
content itself is deleted (cascade is on brands, not content, so the delete
path removes publication rows explicitly).

**Publishing.** The Publish control on an article or an insight becomes a
small panel: every brand that is active, unexpired and has the matching
feature, each with a checkbox, all ticked by default. Publishing sets the
status as it does today *and* writes the publication rows in one action. The
same panel on an already-published piece shows where it went and lets Asri add
a brand later or withdraw it from one.

The publish rules that exist today do not move: an insight without a direction
cannot be published, and nothing publishes itself.

**The API.** `/api/v1/{lang}/articles` and `/api/v1/{lang}/insights` return
only pieces with a live publication row for the calling brand. They gain a
sync contract:

```
GET /api/v1/ms/articles?since=2026-12-01T00:00:00Z&limit=50
→ {
    items:   [ { …, updated_at } ],                  // changed since `since`
    removed: [ "slug-or-id", … ],                    // withdrawn since `since`
    now:     "2026-12-01T07:15:02.113Z",             // the brand's next cursor
    disclaimer: "…"
  }
```

Without `since` the behaviour is exactly what it is today (newest N), so
nothing that already reads the API breaks.

## Duplicate copies, and what is not being done

The same piece on several client sites means Google picks one and ignores the
rest. The usual fix, a `rel=canonical` back to one origin, is exactly what
white label forbids: it would sit in the page source of every client site and
name Saga X as the owner.

So there is no cross-canonical, no public archive at Saga X, and each client
says the piece is its own. Google's choice is uncontrolled and that is
accepted.

Two ways out exist if a client ever presses on it, and neither needs a design
change: send a piece to **one** brand only — the publish panel already makes
that a tick-box — or have HQ write a separate angle per brand, which doubles
the AI cost per brand and can be decided piece by piece.

## Part 2 — withdrawn: the public archive

An earlier draft gave every piece a home at `sagaxventures.com/news` for the
brands to point at. White label rules it out, and the archive had no other
reason to exist, so it is not being built. `canonical_url` leaves the API
payload with it, and insights need no slug.

## Part 3 — Mastery: taking delivery

Mastery keeps its own `insights` table, its own admin, its own look. The sync
adds rows beside the hand-written ones and never touches those:

- `source text not null default 'own'` — `'hq'` for everything the sync writes.
- `hq_kind`, `hq_id` — what it came from, unique together, so a repeat sync
  updates rather than duplicates.

**The job.** `GET /api/sync/hq` (bearer-protected, Vercel cron every 15
minutes): read the stored cursor, call HQ's two endpoints with `since`, upsert
`items`, mark `removed` as unpublished, store `now` as the new cursor. It is
safe to run twice and safe to run late.

**Mapping.** HQ's body (`summary` plus `{ heading, text }` sections) becomes
Mastery's blocks: a paragraph for the summary, then a heading and a paragraph
per section. Cover: HQ's image URL, hot-linked. `push_on_publish` is false for
synced rows — a sync must never set off members' phones. `social_caption`
stays null.

Language: Mastery is an English site, so it pulls `/api/v1/en/…`. The Malay
version stays in HQ for a brand that wants it.

Category: HQ's categories (gold, currencies, economy, central-banks,
geopolitics, trade, energy) do not exist on Mastery. Synced pieces land in
**Market Outlook**, which is the honest fit for all of them. *(Builder's call;
Mastery's own categories may be restructured instead, in its own PR.)*

Visibility, as Asri set it: daily articles from the wire are **public** — they
are what brings readers in. Insights are **members only**, because an insight
is Asri's own analysis and registered clients are who it is for.

## What is left to the builder

- How the publish panel looks when a piece has gone to several brands and one
  is being withdrawn.
- Whether the sync also asks for Malay once a brand licenses both languages;
  the design supports it, Mastery does not need it.
- Mastery's rendering of a synced piece inside its existing `InsightArticle`,
  and whether its categories are reshaped to fit HQ's.

## Order of work

1. HQ: `publications`, the publish panel, the API's `since`/`removed`
   contract. One PR, with the migration for Asri to run.
2. Mastery: columns, sync job, rendering. A PR in that repo, and a second one
   if its own structure is reshaped along the way.

After 1, brands get only what they were sent. After 2, Mastery is live on it.
