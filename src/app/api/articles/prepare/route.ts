import { authorised } from "@/lib/record-feed";
import { LOOKBACK_HOURS, prepareMorningArticle } from "@/lib/articles/morning";

/**
 * The morning article: one draft a day from the wire, waiting before seven.
 *
 * Scheduled in vercel.json, which sends `Bearer $CRON_SECRET`; the ingest
 * secret works too, for a manual run.
 *
 * It writes a draft and nothing more. Publishing to every brand stays a
 * decision Asri makes with the piece in front of him.
 *
 * Writing, drawing and translating take minutes, which is why maxDuration is
 * what it is. Running twice in a day is harmless: the day is unique, and the
 * second run says so instead of writing again.
 */

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: Request): Promise<Response> {
  const secrets = [process.env.CRON_SECRET, process.env.TERMINAL_INGEST_SECRET].filter(
    (s): s is string => Boolean(s),
  );
  if (secrets.length === 0) {
    return Response.json({ error: "The morning article is not configured" }, { status: 503 });
  }
  const header = request.headers.get("authorization");
  if (!secrets.some((s) => authorised(header, s))) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "ANTHROPIC_API_KEY is not set, so nothing can be written" }, { status: 503 });
  }

  try {
    const result = await prepareMorningArticle();
    // The body is for the scheduler's log, which is where this is read from.
    return Response.json({ lookbackHours: LOOKBACK_HOURS, ...result });
  } catch (error) {
    console.error("articles: the morning run failed", error);
    return Response.json({ error: "Could not write the morning article" }, { status: 500 });
  }
}
