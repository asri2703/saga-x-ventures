import { serviceClient } from "@/lib/supabase";
import type { RecordAccount } from "@/lib/record-accounts";

/**
 * Whether the record feed is still arriving, and whether to say so.
 *
 * The feed stopped once and stayed stopped for nine days. Nothing on the
 * site said so: the chart kept drawing the last reading it had, which is
 * the correct thing for a chart to do and the worst thing for anybody
 * relying on it. The page cannot tell a quiet account from a dead one, and
 * neither can a reader, so something off the page has to.
 *
 * This file holds only the decision, with no clock and no database in it,
 * so the awkward cases — the boundary, the account that never reported,
 * the second email nobody wants — are settled in tests rather than in
 * production at three in the morning.
 *
 * The rule is deliberately dull: speak when the state changes, and
 * otherwise say nothing. An alert that repeats every hour is an alert that
 * gets filtered into a folder, and then the next outage is silent again
 * for a different reason.
 */

/**
 * How long a feed may go quiet before it counts as stopped.
 *
 * The EA posts hourly, so this is three missed posts. One missed post is
 * ordinary — a terminal restart, a deployment, a broker disconnect over
 * the top of the hour — and alerting on it would train the owner to ignore
 * the alert. Three in a row is not ordinary.
 */
export const STALE_AFTER_MS = 3 * 60 * 60 * 1000;

export type Reading = {
  login: number;
  /** The account's name on the page, so the email reads like the site. */
  label: string;
  /** When this account last reported, or null if it never has. */
  newest: Date | null;
};

export type WatchInput = {
  /** One per configured account, whatever its state. */
  readings: Reading[];
  /** Logins already reported stale and not yet reported recovered. */
  alerted: Set<number>;
  now: Date;
};

export type WatchResult = {
  /** Everything currently quiet, whether or not it has been reported. */
  stale: Reading[];
  /** Quiet and not yet reported: this is what an email is for. */
  newlyStale: Reading[];
  /** Reported quiet, and reporting again: worth one message, then done. */
  recovered: Reading[];
};

/** How long this account has been quiet, or null if it never reported. */
export function quietFor(reading: Reading, now: Date): number | null {
  if (!reading.newest) return null;
  return now.getTime() - reading.newest.getTime();
}

function isStale(reading: Reading, now: Date): boolean {
  const quiet = quietFor(reading, now);
  // Never reported is stale: a configured account with no data renders the
  // "the line starts the day this account's feed is connected" note, which
  // looks to a reader exactly like an account that is merely new.
  if (quiet === null) return true;
  return quiet > STALE_AFTER_MS;
}

export function watchFeed({ readings, alerted, now }: WatchInput): WatchResult {
  const stale = readings.filter((r) => isStale(r, now));
  const staleLogins = new Set(stale.map((r) => r.login));

  return {
    stale,
    newlyStale: stale.filter((r) => !alerted.has(r.login)),
    // Only accounts still on the list recover. A login dropped from the
    // configuration has not come back — nobody is watching it — and
    // announcing it as recovered would be a claim about a feed that is not
    // being read. Clearing its row is the caller's business.
    recovered: readings.filter(
      (r) => alerted.has(r.login) && !staleLogins.has(r.login),
    ),
  };
}

/* ------------------------------------------------------------------ *
 * Storage. Kept below the rule and out of it, so the rule stays testable
 * without a database.
 * ------------------------------------------------------------------ */


/**
 * When each configured account last reported.
 *
 * One query, not one per account: the list is short now, but a query per
 * account in a loop is how a cheap hourly job becomes a slow one nobody
 * notices has started timing out.
 *
 * An account with no rows comes back with `newest: null` rather than being
 * dropped. Dropping it would make "never connected" indistinguishable from
 * "not configured", and the never-connected case is the one this watchdog
 * most needs to see.
 */
export async function feedReadings(
  accounts: RecordAccount[],
): Promise<Reading[]> {
  if (accounts.length === 0) return [];

  const db = serviceClient();
  const { data, error } = await db
    .from("account_snapshots")
    .select("login, taken_at")
    .in(
      "login",
      accounts.map((a) => a.login),
    )
    .order("taken_at", { ascending: false });

  if (error) {
    throw new Error(`record-watch readings: ${error.message}`);
  }

  const newest = new Map<number, Date>();
  for (const row of (data ?? []) as { login: number; taken_at: string }[]) {
    // Ordered newest first, so the first row seen for a login is its latest.
    if (!newest.has(row.login)) newest.set(row.login, new Date(row.taken_at));
  }

  return accounts.map((a) => ({
    login: a.login,
    label: a.label,
    newest: newest.get(a.login) ?? null,
  }));
}

/** The logins the owner has already been told about. */
export async function alertedLogins(): Promise<Set<number>> {
  const db = serviceClient();
  const { data, error } = await db.from("record_feed_alerts").select("login");
  if (error) throw new Error(`record-watch alerts: ${error.message}`);
  return new Set((data ?? []).map((r: { login: number }) => r.login));
}

/** Remember that these have been reported. Called after the send, never before. */
export async function markAlerted(logins: number[]): Promise<void> {
  if (logins.length === 0) return;
  const db = serviceClient();
  const { error } = await db
    .from("record_feed_alerts")
    .upsert(logins.map((login) => ({ login })), { onConflict: "login" });
  if (error) throw new Error(`record-watch mark: ${error.message}`);
}

/** Forget these: either they came back, or they are no longer published. */
export async function clearAlerted(logins: number[]): Promise<void> {
  if (logins.length === 0) return;
  const db = serviceClient();
  const { error } = await db
    .from("record_feed_alerts")
    .delete()
    .in("login", logins);
  if (error) throw new Error(`record-watch clear: ${error.message}`);
}
