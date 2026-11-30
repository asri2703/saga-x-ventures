import { serveApi } from "@/lib/brands/api";
import { FEATURES } from "@/lib/brands/types";

/**
 * Who the key belongs to and what it may read: a quick check for a brand's
 * developer that the key works.
 *
 *   GET /api/v1/en/me
 *   Authorization: Bearer sgx_...
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/me">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, null, "me", async ({ brand }) => ({
    brand: { name: brand.name, slug: brand.slug },
    languages: brand.languages,
    features: FEATURES.filter((f) => brand.features.includes(f)),
    access_until: brand.expires_on,
    rate_per_minute: brand.rate_per_minute,
    endpoints: FEATURES.filter((f) => brand.features.includes(f)).map((f) => `/api/v1/${lang}/${f}`),
  }), 0);
}
