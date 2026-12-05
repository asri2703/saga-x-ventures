import { notifyFeedStale } from "@/lib/notify";
import { recordAccounts } from "@/lib/record-accounts";
import { authorised } from "@/lib/record-feed";
import {
  alertedLogins,
  clearAlerted,
  feedReadings,
  markAlerted,
  quietFor,
  watchFeed,
} from "@/lib/record-watch";

/**
 * The hourly check that the record is still being fed.
 *
 * The feed died on 26 November and nobody knew until 5 December. Nothing
 * was broken loudly: the EA was not attached after the fleet was rebuilt,
 * the site went on drawing the last reading it had, and a nine-day-old
 * chart looks like a quiet fortnight. There is no version of this page
 * that can tell the owner — the page is the thing that is wrong — so the
 * telling has to happen somewhere the page is not.
 *
 * Called by Vercel's scheduler (see vercel.json) with
 * `Authorization: Bearer $CRON_SECRET`. Without the secret it answers 503
 * rather than running, like the other scheduled routes: an endpoint that
 * emails the owner should not be reachable by anyone who learns the path.
 *
 * The send comes before the write, always. A row that says "already told
 * him" written before an email that then failed is an outage reported to
 * nobody, for ever — the one outcome worse than no watchdog, because the
 * silence now looks deliberate.
 */

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return Response.json({ error: "The feed watch is not configured" }, { status: 503 });
  }
  if (!authorised(request.headers.get("authorization"), secret)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }

  const accounts = recordAccounts();
  if (accounts.length === 0) {
    // Nothing is published, so nothing can be stale. Not an error: this is
    // what a fresh environment looks like before the logins are set.
    return Response.json({ ok: true, checked: 0, stale: 0 });
  }

  let readings;
  let alerted;
  try {
    [readings, alerted] = await Promise.all([
      feedReadings(accounts),
      alertedLogins(),
    ]);
  } catch (error) {
    console.error("record watch: could not read the state", error);
    return Response.json({ error: "Could not read the state" }, { status: 500 });
  }

  const now = new Date();
  const { stale, newlyStale, recovered } = watchFeed({ readings, alerted, now });

  // Rows for logins that are no longer configured. Dropping an account
  // from the page is a decision, not a recovery, so it earns no message —
  // but the row has to go, or it would silence the alert if that login
  // were ever published again.
  const configured = new Set(accounts.map((a) => a.login));
  const orphans = [...alerted].filter((login) => !configured.has(login));

  try {
    if (newlyStale.length > 0 || recovered.length > 0) {
      await notifyFeedStale({
        stale: newlyStale.map((r) => ({
          label: r.label,
          login: r.login,
          quietFor: quietFor(r, now),
        })),
        recovered: recovered.map((r) => ({ label: r.label, login: r.login })),
      });

      await markAlerted(newlyStale.map((r) => r.login));
      await clearAlerted(recovered.map((r) => r.login));
    }

    await clearAlerted(orphans);
  } catch (error) {
    console.error("record watch: could not report", error);
    return Response.json({ error: "Could not report" }, { status: 500 });
  }

  return Response.json({
    ok: true,
    checked: accounts.length,
    stale: stale.length,
    newlyStale: newlyStale.length,
    recovered: recovered.length,
  });
}
