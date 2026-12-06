import { notFound, serveApi } from "@/lib/brands/api";
import { hasMalay, presentEducation } from "@/lib/brands/present";
import { isLiveFor } from "@/lib/brands/publications";
import { readPublishedBySlug } from "@/lib/education/store";

/** One published guide by its slug: GET /api/v1/en/education/{slug} */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/education/[slug]">): Promise<Response> {
  const { lang, slug } = await ctx.params;
  return serveApi(request, lang, "education", "education/one", async ({ brand, lang }) => {
    const guide = await readPublishedBySlug(slug);
    if (!guide || (lang === "ms" && !hasMalay(guide))) return notFound("Guide");
    // Published is not the same as sent here. A brand that was not sent this
    // guide is told it does not exist, which is all it needs to know.
    if (!(await isLiveFor(brand.id, "education", guide.id))) return notFound("Guide");
    return { item: presentEducation(guide, lang) };
  });
}
