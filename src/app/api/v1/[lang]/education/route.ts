import { intParam, serveApi, sinceParam } from "@/lib/brands/api";
import { hasMalay, presentEducation } from "@/lib/brands/present";
import { changedFor, changedSince, liveFor } from "@/lib/brands/publications";
import { isTopic } from "@/lib/education/topics";
import { listGuides } from "@/lib/education/store";

/**
 * The education guides this brand was sent, in teaching order.
 *
 *   GET /api/v1/en/education?limit=50&topic=basics
 *   GET /api/v1/ms/education?since=2026-12-01T00:00:00Z
 *   Authorization: Bearer sgx_...
 *
 * Unlike articles and insights these are NOT newest first. A guide carries
 * its `topic` and `sort_order` so a brand can lay out the same structure;
 * handing them over by date would turn a learning section into a blog on the
 * brand's site, which is the one thing this content must not become.
 *
 * `since` works as it does elsewhere: what changed, what was withdrawn, and
 * the cursor for next time. A brand's FIRST sync must be made without
 * `since`, or it never sees the guides sent before its first call.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request, ctx: RouteContext<"/api/v1/[lang]/education">): Promise<Response> {
  const { lang } = await ctx.params;
  return serveApi(request, lang, "education", "education", async ({ brand, lang, url }) => {
    // A guide section is read whole, so the default is generous where
    // articles default to ten: a brand laying out its own /learn needs every
    // topic at once, not a page of the newest five.
    const limit = intParam(url, "limit", 50, 1, 200);
    const topic = url.searchParams.get("topic") ?? "";
    if (topic && !isTopic(topic)) return Response.json({ error: "Unknown topic." }, { status: 400 });
    const since = sinceParam(url);
    const now = new Date().toISOString();

    const { live, removed } = since
      ? await changedFor(brand.id, "education", since)
      : { live: await liveFor(brand.id, "education"), removed: [] };
    if (live.length === 0) return { items: [], removed, now };
    const ids = live.map((l) => l.id);

    const rows = await listGuides({ publishedOnly: true, ids, limit: 200 });
    const items = (since ? changedSince(rows, live, since) : rows)
      .filter((g) => !topic || g.topic === topic)
      // A guide with no Malay version yet is left out of the Malay feed
      // rather than served in English under a Malay URL.
      .filter((g) => (lang === "ms" ? hasMalay(g) : true))
      .slice(0, limit)
      .map((g) => presentEducation(g, lang));
    return { items, removed, now };
  });
}
