import { intParam, serveApi } from "@/lib/brands/api";
import { SERIES_MS } from "@/lib/brands/present";
import { nextEventFor } from "@/lib/macro/calendar";
import { SERIES, seriesBySlug } from "@/lib/macro/series";
import { readSeries } from "@/lib/macro/store";

/**
 * US economic data gold and the dollar move on: the latest reading, the one
 * before it, recent history and the next release time.
 *
 *   GET /api/v1/en/macro?series=cpi-yoy,nfp&points=12
 *   Authorization: Bearer sgx_...
 *
 * `series`: comma-separated slugs (default all). `points` 1 to 60 (default 12).
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/macro">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(
    request,
    lang,
    "macro",
    "macro",
    async ({ lang, url }) => {
      const points = intParam(url, "points", 12, 1, 60);
      const asked = (url.searchParams.get("series") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const defs = asked.length ? asked.map((s) => seriesBySlug(s)).filter((d): d is NonNullable<typeof d> => d !== undefined) : SERIES;
      if (asked.length && defs.length === 0) return Response.json({ error: "Unknown series." }, { status: 400 });
      const now = new Date();
      // Daily series need a year back for 12 points to cover; monthly ones need years.
      const since = new Date(now.getTime() - 6 * 365 * 86_400_000).toISOString().slice(0, 10);
      const series = await Promise.all(
        defs.map(async (d) => {
          const obs = await readSeries(d.slug, since);
          const history = obs.slice(-points);
          const latest = obs.at(-1) ?? null;
          const previous = obs.at(-2) ?? null;
          const next = nextEventFor(d.slug, now);
          return {
            slug: d.slug,
            name: lang === "ms" ? (SERIES_MS[d.slug] ?? d.name) : d.name,
            unit: d.unit,
            suffix: d.suffix,
            decimals: d.decimals,
            frequency: d.frequency,
            source: d.source,
            source_url: d.sourceUrl,
            latest,
            previous,
            history,
            next_release: next ? next.at.toISOString() : null,
          };
        }),
      );
      return { series };
    },
    300,
  );
}
