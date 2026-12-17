import { intParam, serveApi, sinceParam } from "@/lib/brands/api";
import { hasMalay, presentArticle } from "@/lib/brands/present";
import { changedFor, changedSince, liveFor } from "@/lib/brands/publications";
import { listArticles } from "@/lib/articles/store";
import { isArticleCategory } from "@/lib/articles/types";
import { autoPublishedAmong } from "@/lib/articles/autopublish";
import { AI_NOTE, AI_NOTE_AUTO } from "@/lib/brands/disclaimer";

/**
 * The articles this brand was sent, newest first.
 *
 *   GET /api/v1/en/articles?limit=20&category=gold
 *   GET /api/v1/ms/articles?since=2026-12-01T00:00:00Z
 *   Authorization: Bearer sgx_...
 *
 * `limit` 1 to 50 (default 20). `category`: gold, currencies, economy,
 * central-banks, geopolitics, trade, energy. On /ms, only articles whose
 * Malay version is ready are listed.
 *
 * `since` is for a brand that keeps its own copy: it returns what changed
 * after that moment, the ids withdrawn since then under `removed`, and the
 * time to send as `since` next run under `now`. Without it the answer is the
 * plain newest-first list, exactly as before.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/articles">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "articles", "articles", async ({ brand, lang, url }) => {
    const limit = intParam(url, "limit", 20, 1, 50);
    const cat = url.searchParams.get("category") ?? "";
    if (cat && !isArticleCategory(cat)) return Response.json({ error: "Unknown category." }, { status: 400 });
    const since = sinceParam(url);
    const now = new Date().toISOString();

    const { live, removed } = since
      ? await changedFor(brand.id, "article", since)
      : { live: await liveFor(brand.id, "article"), removed: [] };
    if (live.length === 0) return { items: [], removed, now };
    const ids = live.map((l) => l.id);

    const rows = await listArticles({
      publishedOnly: true,
      ids,
      // On /ms the untranslated ones fall away after the query, and a sync
      // drops what it already has, so ask for more than the page size and
      // cut it afterwards.
      limit: since || lang === "ms" ? 100 : limit,
      category: cat && isArticleCategory(cat) ? cat : undefined,
    });
    const picked = (since ? changedSince(rows, live, since) : rows)
      .filter((a) => lang === "en" || hasMalay(a))
      .slice(0, limit);
    // An article that went out through auto-publish was checked by rules,
    // not read by a person; its note says so, and so does the answer's
    // when it lists one.
    const auto = await autoPublishedAmong(picked.map((a) => a.id));
    const items = picked.map((a) => ({
      ...presentArticle(a, lang),
      auto_published: auto.has(a.id),
      ai_note: (auto.has(a.id) ? AI_NOTE_AUTO : AI_NOTE)[lang],
    }));
    return { items, removed, now, ...(auto.size > 0 ? { ai_note: AI_NOTE_AUTO[lang] } : {}) };
  });
}
