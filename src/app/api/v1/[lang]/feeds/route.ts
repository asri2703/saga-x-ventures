import { intParam, serveApi } from "@/lib/brands/api";
import { presentStory } from "@/lib/brands/present";
import { malayBriefs } from "@/lib/i18n/briefs";
import { ASSETS, type Asset } from "@/lib/terminal/classify";
import { groupBySlug } from "@/lib/terminal/sections";
import { readFeed } from "@/lib/terminal/store";

/**
 * The news feed as our own briefs: what happened, why it matters, what it
 * means for gold, what to watch, the instruments it moves and links to
 * every outlet that carried it. Outlets' own headlines and text are not
 * passed on; that writing is theirs.
 *
 *   GET /api/v1/en/feeds?hours=24&min=medium&limit=30&asset=XAUUSD&section=war
 *   Authorization: Bearer sgx_...
 *
 * `hours` 1 to 72 (default 24), `min` low | medium | high (default medium),
 * `limit` 1 to 50 (default 30). On /ms, briefs are translated the first
 * time they are asked for; any not ready yet come back in English with
 * "language": "en" and are Malay on a later call.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const IMPACTS = ["low", "medium", "high"] as const;

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/feeds">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "feeds", "feeds", async ({ lang, url }) => {
    const hours = intParam(url, "hours", 24, 1, 72);
    const limit = intParam(url, "limit", 30, 1, 50);
    const minParam = url.searchParams.get("min") ?? "medium";
    const minImpact = (IMPACTS as readonly string[]).includes(minParam) ? (minParam as (typeof IMPACTS)[number]) : "medium";
    const assetParam = url.searchParams.get("asset") ?? "";
    const asset = (ASSETS as readonly string[]).includes(assetParam) ? (assetParam as Asset) : null;
    const group = groupBySlug(url.searchParams.get("section") ?? "");
    const rows = await readFeed({
      since: new Date(Date.now() - hours * 3_600_000),
      minImpact,
      limit: limit * 2,
      asset,
      category: group?.categories ?? null,
    });
    const withBrief = rows.filter((r) => r.brief).slice(0, limit);
    const ms = lang === "ms" ? await malayBriefs(withBrief) : new Map();
    const items = withBrief
      .map((r) => presentStory({ ...r, brief_ms: ms.get(r.id) ?? null }, lang))
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return { items };
  });
}
