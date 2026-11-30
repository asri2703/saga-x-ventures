import { notFound, serveApi } from "@/lib/brands/api";
import { hasMalay, presentArticle } from "@/lib/brands/present";
import { readPublishedBySlug } from "@/lib/articles/store";

/** One published article by its slug: GET /api/v1/en/articles/{slug} */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/articles/[slug]">): Promise<Response> {
  const { lang, slug } = await ctx.params;
  return serveApi(request, lang, "articles", "articles/one", async ({ lang }) => {
    const article = await readPublishedBySlug(slug);
    if (!article || (lang === "ms" && !hasMalay(article))) return notFound("Article");
    return { item: presentArticle(article, lang) };
  });
}
