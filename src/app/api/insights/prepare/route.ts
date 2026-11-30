import { authorised } from "@/lib/record-feed";
import { LOOKBACK_HOURS, prepareDrafts, prepareTopic } from "@/lib/insights/prepare";

/**
 * Has an insight waiting whenever a number lands.
 *
 * Scheduled in vercel.json, which sends `Bearer $CRON_SECRET`; the ingest
 * secret works too, for a manual run. It runs after the macro refresh, so
 * the figures the draft is written from are the new ones.
 *
 * The draft stops before the prediction. Asri's call on gold is the one
 * thing here no job may make for him, and the writer is never shown the
 * section — see lib/insights/prepare.ts.
 *
 * Writing several articles takes minutes, which is why maxDuration is what
 * it is. Running twice over the same release is harmless: a draft is
 * unique per release instant and the second attempt is dropped.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const secrets = [process.env.CRON_SECRET, process.env.TERMINAL_INGEST_SECRET].filter(
    (s): s is string => Boolean(s),
  );
  if (secrets.length === 0) {
    return Response.json({ error: "Insight drafts are not configured" }, { status: 503 });
  }
  const header = request.headers.get("authorization");
  if (!secrets.some((s) => authorised(header, s))) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "ANTHROPIC_API_KEY is not set, so nothing can be written" }, { status: 503 });
  }

  // A manual run for one topic, whatever the calendar says:
  //   GET /api/insights/prepare?topic=cpi
  const topic = new URL(request.url).searchParams.get("topic");

  try {
    const result = topic ? await prepareTopic(topic, apiKey) : await prepareDrafts(apiKey);
    // The body is for the scheduler's log, which is where this is read from.
    return Response.json(topic ? result : { lookbackHours: LOOKBACK_HOURS, ...result });
  } catch (error) {
    console.error("insights: the sweep failed", error);
    return Response.json({ error: "Could not prepare the drafts" }, { status: 500 });
  }
}
