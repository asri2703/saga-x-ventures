import { intParam, serveApi } from "@/lib/brands/api";
import { COT_GROUP_MS, COT_MS, leanWord } from "@/lib/brands/present";
import { nextRelease } from "@/lib/cot/schedule";
import { readCotLatest } from "@/lib/cot/store";

/**
 * Smart money: CFTC positioning of the speculative group in gold, the dollar
 * index and the major currencies, with the next release time.
 *
 *   GET /api/v1/en/cot?weeks=8
 *   Authorization: Bearer sgx_...
 *
 * `lean` is how that group leans on the pair a trader trades: up, down or
 * flat (naik, turun or mendatar on /ms).
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/cot">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(
    request,
    lang,
    "cot",
    "cot",
    async ({ lang, url }) => {
      const weeks = intParam(url, "weeks", 8, 1, 52);
      const now = new Date();
      const views = await readCotLatest(now, weeks);
      const next = nextRelease(now);
      return {
        markets: views.map((v) => ({
          slug: v.market.slug,
          symbol: v.market.symbol,
          name: lang === "ms" ? (COT_MS[v.market.slug] ?? v.market.name) : v.market.name,
          group: lang === "ms" ? (COT_GROUP_MS[v.market.specLabel] ?? v.market.specLabel) : v.market.specLabel,
          report_date: v.date,
          net: v.net,
          change: v.change,
          long_share: Math.round(v.longShare * 1000) / 1000,
          lean: leanWord(v.pairBias, lang),
          history: v.history,
        })),
        next_release: { at: next.at.toISOString(), delayed: next.delayed, estimated: next.estimated },
        source: "CFTC Commitments of Traders, futures only",
      };
    },
    300,
  );
}
