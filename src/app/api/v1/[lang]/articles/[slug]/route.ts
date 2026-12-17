import { notFound, serveApi } from "@/lib/brands/api";
import { hasMalay, presentArticle } from "@/lib/brands/present";
import { isLiveFor } from "@/lib/brands/publications";
import { readPublishedBySlug } from "@/lib/articles/store";
import { autoPublishedAmong } from "@/lib/articles/autopublish";
import { AI_NOTE, AI_NOTE_AUTO } from "@/lib/brands/disclaimer";

/** One published article by its slug: GET /api/v1/en/articles/{slug} */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/articles/[slug]">): Promise<Response> {
  const { lang, slug } = await ctx.params;
  return serveApi(request, lang, "articles", "articles/one", async ({ brand, lang }) => {
    const article = await readPublishedBySlug(slug);
    if (!article || (lang === "ms" && !hasMalay(article))) return notFound("Article");
    // Published is not the same as sent here. A brand that was not sent this
    // piece is told it does not exist, which is all it needs to know.
    if (!(await isLiveFor(brand.id, "article", article.id))) return notFound("Article");
    const auto = (await autoPublishedAmong([article.id])).has(article.id);
    const note = (auto ? AI_NOTE_AUTO : AI_NOTE)[lang];
    return { item: { ...presentArticle(article, lang), auto_published: auto, ai_note: note }, ai_note: note };
  });
}
