import { intParam, serveApi } from "@/lib/brands/api";
import { hasMalay, presentInsight } from "@/lib/brands/present";
import { listInsights } from "@/lib/insights/store";
import { topicBySlug } from "@/lib/insights/topics";

/**
 * Published insights, newest first, each with its market prediction
 * (direction, label, reason) apart from the rest so a brand can show it on
 * its own.
 *
 *   GET /api/v1/en/insights?limit=10&topic=nfp
 *   Authorization: Bearer sgx_...
 *
 * `topic`: nfp, cpi, fomc, pce, ppi, gdp, gold.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/insights">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "insights", "insights", async ({ lang, url }) => {
    const limit = intParam(url, "limit", 10, 1, 50);
    const topic = url.searchParams.get("topic") ?? "";
    if (topic && !topicBySlug(topic)) return Response.json({ error: "Unknown topic." }, { status: 400 });
    const rows = await listInsights({ publishedOnly: true, limit: 100 });
    const items = rows
      .filter((i) => !topic || i.topic === topic)
      .filter((i) => (lang === "ms" ? i.language === "ms" || hasMalay(i) : i.language === "en"))
      .slice(0, limit)
      .map((i) => presentInsight(i, lang));
    return { items };
  });
}
