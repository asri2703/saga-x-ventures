# Education: a teaching section, written at HQ, published to Saga X and to brands

**Status:** awaiting Asri's approval. Nothing built.
**Date:** 2026-12-06

## Intent, and why now

`/blog` on sagaxventures.com is labelled "Writing" and holds no posts. The
label describes what Asri does rather than what the reader gets, and the
section is empty because publishing a post means adding a markdown file to a
public git repository — so every post needs a developer, and no post has ever
been written.

Asri's decision: readers should come to **learn something**. That changes two
things at once. The public section gets a different name, a different shape,
and a different kind of content; and the place pieces are written moves from
the repo to the HQ admin desk he already uses daily.

Education becomes a third content product at HQ, beside the two that exist:

| Product | What it is | Who sees it | Shelf life |
|---|---|---|---|
| **Articles** | daily news write-ups | public, on brands' sites | a day |
| **Insights** | the call on a market | paying members | days |
| **Education** | teaching a thing once, properly | public, free | years |

Education is free and public like articles, but it is not news: it is not
drafted by a job, it is not ordered by date, and it stays true.

## Goals

- Asri writes and publishes a guide from the HQ admin desk, with no developer
  and no commit.
- The same guide can be sent to client brands, through the machinery that
  already sends articles and insights.
- The public section reads as a place to learn: grouped by topic, with a clear
  place to start.
- Bilingual, through the Malay pipeline articles and insights already use.
- Pictures come from the three sources Asri already has: upload, AI, photo
  library (Unsplash, Pexels, Wikimedia).

## Non-goals

- No AI auto-draft. The daily article pipeline exists because the wire produces
  news every day; a teaching guide is Asri's own knowledge and the automation
  that would "help" would only produce filler. Nothing drafts a guide.
- No courses, no progress tracking, no quizzes, no sign-in. Education is free
  and anonymous.
- No video, no attachments, in this version.
- No comments.
- Events stay parked (Asri's call, 2026-12-06): a listing page with nothing to
  list would be empty however it is decorated.

## Anti-goals

Things that would make this a failure even if it shipped and worked.

- **A second blog.** If the public page ends up a reverse-chronological list of
  posts with dates on them, nothing has been gained but a rename.
- **Teaching that sells.** A guide that exists to move the reader toward a
  product is marketing wearing a teacher's coat, and readers can tell.
- **Education that cannot be written.** If publishing a guide still needs a
  developer at the end of this, the whole exercise was decoration.

## Constraints

- **The repo is public.** No logins, secrets, keys or VPS addresses — not in
  code, not in a test, not in a comment, not in a PR body.
- **White label.** Nothing sent to a client brand may carry the Saga X name,
  in the payload or in the writer's prompt. Education is syndicated, so the
  existing guards apply to it unchanged.
- **No win-rate, guaranteed-profit or return-projection claims.**
  `src/lib/__tests__/claims.test.ts` blocks these and must not be loosened.
  This matters more here than anywhere else on the site: a teaching piece about
  strategy is exactly where a projection would feel natural to write.
- **One PR.** All of this in a single PR. **Asri merges; Claude never merges.**
- Code, comments, UI copy and commits in English. Replies to Asri in Malay.
- Next.js 16 — read `node_modules/next/dist/docs/` before using an unfamiliar
  API. Tailwind v4; HQ tokens are scoped to `.hq`.
- Supabase project `kfjsdlqkebrepwjciedr`. Service-role only, RLS on with no
  policies, like every other table here. **Do not change cron jobs through the
  Supabase MCP.**
- TDD: every piece of pure logic gets a test written first and watched fail.

## Approaches

Three ways were considered for where a guide lives and how its order is kept.

**1. A new `category` on the existing `articles` table.** Cheapest: one table,
one feed, one admin screen, nothing new. Rejected — `articles` has no place to
keep an order, so the section would still be a date-descending list, which is
the anti-goal. It would also mix a piece that is true for years into a table
whose rows are stale in a day, and every article query would need to learn to
exclude a category.

**2. Its own table, with topics listed in code.** A new `education` table, and
the topics ("Basics", "Risk", "Copytrade", …) as a list in
`src/lib/education/topics.ts`, mirroring the pattern `src/lib/insights/topics.ts`
already establishes. Each guide carries a topic slug and a sort order within it.
Adding a topic is a small code change.

**3. Its own table, with topics in a second table.** As above, but topics are
rows Asri adds and reorders from the admin desk. More flexible, at the price of
another table, another admin screen, and an ordering UI.

**Chosen: 2**, on Asri's call. The topics of a teaching section change rarely —
"Basics" and "Risk" will still be the topics next year — so 3 buys a freedom
that would be exercised about once a year, at the cost of work now. The
in-code pattern is already established in this codebase for insights.

## What was decided

### Names

- **Public section: "Learn", at `/learn`.** It names what the reader wants to
  do. "Insights" and "Articles" are both taken by products with different
  audiences, so neither name can be reused. "Learn" sits as the free rung under
  paid Coaching, which reads as a ladder rather than a collision.
- **HQ desk section: "Education"**, at `/apps/admin/education`, beside Articles
  and Insights. Singular — UI copy is English.
- `/blog` redirects permanently to `/learn`. `content/blog` holds only
  `.gitkeep`, so nothing is lost; `src/lib/blog.ts` and the markdown reader go.
  *(Claude's call: there is no published post to preserve, and keeping two
  publishing paths is how the section goes empty again.)*
- The nav label in `site-header.tsx` and `site-footer.tsx` changes from
  "Writing" to "Learn".

### The data

A new `education` table, modelled on `insights` (0016) with the bilingual
columns articles and insights were given in 0020:

- `id`, `slug` (unique, for `/learn/[slug]`)
- `topic` text — a slug from `TOPICS`, validated in code, not by a DB constraint
  (a new topic must not need a migration)
- `sort_order` int — position within the topic; ties break by `created_at`
- `title`, `body` jsonb (`{ dek, sections: [{ heading, text }] }`, the shape
  articles already use), `status` draft|published, `published_at`
- bilingual: `title_ms`, `body_ms`, `ms_status` (pending|ready|stale|failed),
  `ms_updated_at`, `image_alt_ms` — so `hasMalay()` in
  `src/lib/brands/present.ts` works on an education row unchanged
- picture columns as `pictures/store.ts` writes them: `image_url`,
  `image_source`, `image_credit`, `image_link`, `image_model`, `image_prompt`,
  `image_alt`
- `created_at`, `updated_at`
- RLS enabled, no policies.

**"Start here" is not a column.** The first guide of the first topic *is* where
you start; the page labels it. A flag would be a second source of truth for the
same fact. *(Claude's call.)*

### What education reuses, and what that costs

Three unions in the existing code are the whole integration, which is what
makes this cheap:

| Place | Change |
|---|---|
| `src/lib/brands/publications.ts` — `Kind` | add `"education"` |
| `supabase/migrations` — `publications.kind` check | add `'education'` |
| `src/lib/pictures/rules.ts` — `PictureKind` | add `"education"` |
| `src/lib/pictures/store.ts` — `TABLE` | add `education: "education"` |
| `src/lib/brands/types.ts` — `FEATURES` | add `"education"` + a `FEATURE_NAMES` label |

Because `FEATURES` gains a value and `brandAccess` checks membership, **no
existing brand receives education until Asri ticks it** on that brand. That is
the right default and needs no extra work.

Pictures therefore arrive complete — upload, AI draw, and photo library — with
no new picture code.

### Admin desk

`/apps/admin/education` and `/apps/admin/education/[id]`, following the shape of
the insights desk (`page.tsx`, `[id]/page.tsx`, `actions.ts`, `loading.tsx`):
list with status, a new-guide action, an editor with title/body sections, the
topic and sort-order controls, the picture panel (`components/hq/picture-panel.tsx`,
reused), the Malay panel, and the Publish control with its panel of licensed
brands — the same control articles and insights use, so ticking brands,
withdrawing, and `removed_at` behave identically.

### Brand feed

`GET /api/v1/{lang}/education`, and `GET /api/v1/{lang}/education/{slug}`,
written to match the insights routes exactly: `serveApi(request, lang,
"education", "education", …)`, `?limit`, `?topic`, `?since` returning
`{ items, removed, now }`, a single-piece 404 for a brand that was not sent the
piece, and `presentEducation(row, lang)` in `src/lib/brands/present.ts`.

A brand's first sync must be **cursor-less**, or it never sees guides sent
before its first call — the failure already found and recorded for Mastery's
insights on 2026-12-05.

### The public section

sagaxventures.com and apps.sagaxventures.com are **the same repo, the same
Vercel project and the same Supabase project**. So Saga X's own `/learn` reads
the `education` table directly in a server component. It does **not** need
`content-feed.ts`, a cron, or a sync cursor — that machinery exists for client
brands, which are separate applications. This is the single biggest
simplification available and it should not be given up for symmetry.

- `/learn` — topics in `TOPICS` order; under each, its published guides in
  `sort_order`. The first card of the first topic is marked as the place to
  start. No dates on cards: a guide that is still true should not look stale.
- `/learn/[slug]` — the guide, its picture, and at the foot the next guide in
  the same topic.
- `revalidate` as the other `(site)` pages use, and the admin publish action
  calls `revalidatePath` for `/learn` and the guide — the same lesson the
  record feed taught, where a route that was revalidated after the section had
  moved hid a nine-day outage.
- Sitemap and metadata updated; `/blog` entries removed.

### Language

**Bilingual, Malay-first for Saga X's own site** — the reader is Malaysian and
this is the one section whose whole job is being understood. English remains
the source language, as it is for articles and insights, with the Malay
produced through the existing `ms_status` pipeline. *(Claude's proposal, not
Asri's decision — correctable.)*

## What is left to the builder

- **The slug.** Generated from the title, matching the pattern articles
  already validate (`/^[a-z0-9-]{1,90}$/`), editable in the desk before the
  first publish, and unique. *(Claude's call: a guide's URL must survive a
  title edit, so it is set once rather than derived on every read.)*
- Which topics ship in `TOPICS`, and their English names. Asri's content call;
  the builder seeds a plausible list and he edits it.
- Migration number (next free: `0025_education.sql`).
- Whether the public `/learn` cards show the picture or only the title — a
  layout judgment, made with a screenshot.
- Exact copy on the "start here" marker.
- Test placement, following `src/lib/__tests__/` convention.

## Not in this design, and still open

- The minimum set of guides worth launching with. A section with one guide is
  honest but thin; this is Asri's content decision, not an engineering one.
- Whether education also appears inside the members' area, or only publicly.
