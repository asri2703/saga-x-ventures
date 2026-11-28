import { intParam, serveApi } from "@/lib/brands/api";
import { hasMalay, presentArticle } from "@/lib/brands/present";
import { listArticles } from "@/lib/articles/store";
import { isArticleCategory } from "@/lib/articles/types";

/**
 * Published articles, newest first.
 *
 *   GET /api/v1/en/articles?limit=20&category=gold
 *   GET /api/v1/ms/articles?limit=20
 *   Authorization: Bearer sgx_...
 *
 * `limit` 1 to 50 (default 20). `category`: gold, currencies, economy,
 * central-banks, geopolitics, trade, energy. On /ms, only articles whose
 * Malay version is ready are listed.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/articles">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "articles", "articles", async ({ lang, url }) => {
    const limit = intParam(url, "limit", 20, 1, 50);
    const cat = url.searchParams.get("category") ?? "";
    if (cat && !isArticleCategory(cat)) return Response.json({ error: "Unknown category." }, { status: 400 });
    const rows = await listArticles({ publishedOnly: true, limit: lang === "ms" ? 100 : limit, category: cat && isArticleCategory(cat) ? cat : undefined });
    const items = rows
      .filter((a) => lang === "en" || hasMalay(a))
      .slice(0, limit)
      .map((a) => presentArticle(a, lang));
    return { items };
  });
}
