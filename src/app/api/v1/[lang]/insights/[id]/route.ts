import { notFound, serveApi } from "@/lib/brands/api";
import { hasMalay, presentInsight } from "@/lib/brands/present";
import { readInsight } from "@/lib/insights/store";

/** One published insight: GET /api/v1/en/insights/{id} */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/insights/[id]">): Promise<Response> {
  const { lang, id } = await ctx.params;
  return serveApi(request, lang, "insights", "insights/one", async ({ lang }) => {
    const insight = await readInsight(id);
    if (!insight || insight.status !== "published") return notFound("Insight");
    const readable = lang === "ms" ? insight.language === "ms" || hasMalay(insight) : insight.language === "en";
    if (!readable) return notFound("Insight");
    return { item: presentInsight(insight, lang) };
  });
}
