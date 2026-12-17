import { authorised } from "@/lib/record-feed";
import { isSlot, runAutopublish } from "@/lib/articles/autopublish";

/**
 * Auto-publish, one slot per call: GET /api/articles/autopublish?slot=morning
 * (8 AM Malaysia time), ?slot=evening (8 PM), ?slot=data (every 15 minutes,
 * acts only 30 to 120 minutes after NFP, CPI or FOMC).
 *
 * Scheduled in vercel.json, which sends `Bearer $CRON_SECRET`; the ingest
 * secret works too, for a manual run.
 *
 * Does nothing until Asri turns the switch on at /admin/articles, and
 * nothing at all while ARTICLE_AUTOPUBLISH_OFF is set. See
 * src/lib/articles/autopublish.ts for every way it says no.
 */

export const dynamic = "force-dynamic";
// The evening and data slots write the article first: writer, Malay and
// picture take minutes.
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const secrets = [process.env.CRON_SECRET, process.env.TERMINAL_INGEST_SECRET].filter(
    (s): s is string => Boolean(s),
  );
  if (secrets.length === 0) {
    return Response.json({ error: "Auto-publish is not configured" }, { status: 503 });
  }
  if (!secrets.some((s) => authorised(request.headers.get("authorization"), s))) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }
  const slot = new URL(request.url).searchParams.get("slot");
  if (!isSlot(slot)) return Response.json({ error: "Unknown slot: morning, evening or data" }, { status: 400 });
  try {
    // The body is for the scheduler's log.
    return Response.json(await runAutopublish(slot));
  } catch (error) {
    console.error("autopublish: the run failed", error);
    return Response.json({ error: "Auto-publish failed" }, { status: 500 });
  }
}
