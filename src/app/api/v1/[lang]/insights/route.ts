import { intParam, serveApi, sinceParam } from "@/lib/brands/api";
import { hasMalay, presentInsight } from "@/lib/brands/present";
import { changedFor, changedSince, liveFor } from "@/lib/brands/publications";
import { listInsights } from "@/lib/insights/store";
import { topicBySlug } from "@/lib/insights/topics";

/**
 * The insights this brand was sent, newest first, each with its market
 * prediction (direction, label, reason) apart from the rest so a brand can
 * show it on its own.
 *
 *   GET /api/v1/en/insights?limit=10&topic=nfp
 *   GET /api/v1/en/insights?since=2026-12-01T00:00:00Z
 *   Authorization: Bearer sgx_...
 *
 * `topic`: nfp, cpi, fomc, pce, ppi, gdp, gold. `since` works as it does on
 * articles: what changed, what was withdrawn, and the next cursor.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/insights">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "insights", "insights", async ({ brand, lang, url }) => {
    const limit = intParam(url, "limit", 10, 1, 50);
    const topic = url.searchParams.get("topic") ?? "";
    if (topic && !topicBySlug(topic)) return Response.json({ error: "Unknown topic." }, { status: 400 });
    const since = sinceParam(url);
    const now = new Date().toISOString();

    const { live, removed } = since
      ? await changedFor(brand.id, "insight", since)
      : { live: await liveFor(brand.id, "insight"), removed: [] };
    if (live.length === 0) return { items: [], removed, now };
    const ids = live.map((l) => l.id);

    const rows = await listInsights({ publishedOnly: true, ids, limit: 100 });
    const items = (since ? changedSince(rows, live, since) : rows)
      .filter((i) => !topic || i.topic === topic)
      .filter((i) => (lang === "ms" ? i.language === "ms" || hasMalay(i) : i.language === "en"))
      .slice(0, limit)
      .map((i) => presentInsight(i, lang));
    return { items, removed, now };
  });
}
