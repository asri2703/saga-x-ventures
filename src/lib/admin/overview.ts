import { serviceClient } from "@/lib/supabase";
import { malaysiaDay } from "@/lib/brands/types";
import { upcoming, type NextEvent } from "@/lib/macro/calendar";
import { topicByEvent, topicBySlug, type Direction } from "@/lib/insights/topics";

/**
 * What the admin desk's first page knows.
 *
 * It used to be six counts. A count says there are three drafts; it does not
 * say which three, and the only way to find out was to open another page. So
 * each reader here returns the rows themselves, short lists a person can read
 * and act on, and every block fails on its own: a dead table takes its own
 * card down, not the page.
 */

async function safe<T>(work: () => Promise<T>, fallback: T, what: string): Promise<T> {
  try {
    return await work();
  } catch (error) {
    console.error(`admin overview: could not read ${what}`, error);
    return fallback;
  }
}

/* ---------------------------------------------------------------- waiting */

export type WaitingInsight = {
  id: string;
  topic: string;
  title: string;
  direction: Direction | null;
  /** Written by the sweep when a release landed, rather than asked for by hand. */
  prepared: boolean;
  createdAt: string;
};

export type WaitingArticle = { id: string; title: string; createdAt: string; malay: string };

export type Waiting = {
  insights: WaitingInsight[];
  articles: WaitingArticle[];
  /** Drafts whose Malay failed, or whose English moved on after it was made. */
  malay: { insights: number; articles: number };
};

export async function readWaiting(): Promise<Waiting> {
  const db = serviceClient();
  const insights = safe(
    async () => {
      const { data, error } = await db
        .from("insights")
        .select("id, topic, title, direction, prepared_for, created_at")
        .eq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: String(row.id),
        topic: topicBySlug(String(row.topic))?.name ?? String(row.topic),
        title: String(row.title),
        direction: (row.direction as Direction | null) ?? null,
        prepared: row.prepared_for !== null,
        createdAt: String(row.created_at),
      }));
    },
    [] as WaitingInsight[],
    "insight drafts",
  );

  const articles = safe(
    async () => {
      const { data, error } = await db
        .from("articles")
        .select("id, title, ms_status, created_at")
        .eq("status", "draft")
        .order("created_at", { ascending: false })
        .limit(8);
      if (error) throw error;
      return (data ?? []).map((row) => ({
        id: String(row.id),
        title: String(row.title),
        createdAt: String(row.created_at),
        malay: String(row.ms_status ?? ""),
      }));
    },
    [] as WaitingArticle[],
    "article drafts",
  );

  const count = (table: string) =>
    safe(
      async () => {
        const { count: n, error } = await db
          .from(table)
          .select("id", { count: "exact", head: true })
          .in("ms_status", ["failed", "stale"]);
        if (error) throw error;
        return n ?? 0;
      },
      0,
      `${table} needing Malay`,
    );

  const [i, a, mi, ma] = await Promise.all([insights, articles, count("insights"), count("articles")]);
  return { insights: i, articles: a, malay: { insights: mi, articles: ma } };
}

/* ----------------------------------------------------------------- health */

export type Signal = {
  name: string;
  /** What this machine does, in the words someone would use to describe it. */
  what: string;
  at: string | null;
  /** How long this may go quiet before anything is wrong, in hours. */
  quietHours: number;
};

export type SignalState = "ok" | "late" | "silent";

/**
 * How a machine is doing, from the last time it left a mark.
 *
 * Twice its own quiet window is the line: a job that runs hourly and has been
 * quiet for three hours missed one run, which happens; a day of silence is a
 * thing that is broken. A machine that has never reported at all is silent,
 * not late, because there is nothing to be late against.
 */
export function stateOf(signal: Signal, now: Date): SignalState {
  if (!signal.at) return "silent";
  const hours = (now.getTime() - new Date(signal.at).getTime()) / 3_600_000;
  if (hours <= signal.quietHours) return "ok";
  if (hours <= signal.quietHours * 2) return "late";
  return "silent";
}

export async function readHealth(): Promise<Signal[]> {
  const db = serviceClient();
  /**
   * When a table last gained a row. `only` narrows it to the rows a job
   * makes: the morning article's signal must not be reset by an article
   * Asri wrote himself, or a dead job would look alive.
   */
  const latest = (table: string, column: string, what: string, only?: string) =>
    safe(
      async () => {
        let query = db.from(table).select(column).order(column, { ascending: false }).limit(1);
        if (only) query = query.not(only, "is", null);
        const { data, error } = await query;
        if (error) throw error;
        const row = (data ?? [])[0] as unknown as Record<string, unknown> | undefined;
        const value = row?.[column];
        return value ? new Date(String(value)).toISOString() : null;
      },
      null as string | null,
      what,
    );

  const [wire, macro, cot, insight, article, mt5] = await Promise.all([
    latest("terminal_news", "fetched_at", "the wire"),
    latest("macro_points", "updated_at", "macro"),
    latest("cot_positions", "updated_at", "COT"),
    latest("insights", "created_at", "insight drafts"),
    latest("articles", "created_at", "the morning article", "prepared_for"),
    latest("account_snapshots", "taken_at", "the MT5 feed"),
  ]);

  return [
    { name: "Wire", what: "News in from the feeds", at: wire, quietHours: 3 },
    { name: "Economy", what: "BLS and BEA figures", at: macro, quietHours: 36 },
    { name: "Smart Money", what: "CFTC positioning, weekly", at: cot, quietHours: 192 },
    { name: "Insight sweep", what: "Drafts written when a release lands", at: insight, quietHours: 48 },
    { name: "Morning article", what: "The day's draft from the wire", at: article, quietHours: 30 },
    { name: "MT5 feed", what: "Account readings from the EA", at: mt5, quietHours: 2 },
  ];
}

/* ------------------------------------------------------------------- next */

export type Release = { name: string; at: string; /** HQ writes an insight for this one. */ written: boolean };

export function releases(now: Date, days = 10, take = 3): Release[] {
  return upcoming(now, days)
    .slice(0, take)
    .map((event: NextEvent) => ({
      name: event.name,
      at: event.at.toISOString(),
      written: Boolean(topicByEvent(event.kind)),
    }));
}

/* ------------------------------------------------------- sales and readers */

export type Trade = {
  orders: { paid: number; pending: number; registered: number; takenSen: number };
  readers: { brand: string; calls: number }[];
};

export async function readTrade(now: Date): Promise<Trade> {
  const db = serviceClient();
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();

  const orders = safe(
    async () => {
      const { data, error } = await db
        .from("orders")
        .select("status, paid_amount_sen")
        .gte("created_at", weekAgo)
        .limit(500);
      if (error) throw error;
      const rows = data ?? [];
      const is = (status: string) => rows.filter((r) => r.status === status).length;
      return {
        paid: is("paid"),
        pending: is("pending"),
        registered: is("registered"),
        // Only what the callback says arrived. A quoted amount is not money.
        takenSen: rows.reduce((sum, r) => sum + Number(r.paid_amount_sen ?? 0), 0),
      };
    },
    { paid: 0, pending: 0, registered: 0, takenSen: 0 },
    "orders",
  );

  const readers = safe(
    async () => {
      const since = malaysiaDay(new Date(now.getTime() - 6 * 86_400_000));
      const { data, error } = await db.from("api_usage").select("brand_id, calls, day").gte("day", since).limit(2000);
      if (error) throw error;
      const byBrand = new Map<string, number>();
      for (const row of data ?? []) {
        const id = String(row.brand_id);
        byBrand.set(id, (byBrand.get(id) ?? 0) + Number(row.calls));
      }
      if (byBrand.size === 0) return [];
      const { data: brands, error: brandError } = await db
        .from("brands")
        .select("id, name")
        .in("id", [...byBrand.keys()]);
      if (brandError) throw brandError;
      const names = new Map((brands ?? []).map((b) => [String(b.id), String(b.name)]));
      return [...byBrand.entries()]
        .map(([id, calls]) => ({ brand: names.get(id) ?? "Unknown brand", calls }))
        .sort((a, b) => b.calls - a.calls)
        .slice(0, 5);
    },
    [] as { brand: string; calls: number }[],
    "API usage",
  );

  const [o, r] = await Promise.all([orders, readers]);
  return { orders: o, readers: r };
}
