import { serviceClient } from "@/lib/supabase";
import { malaysiaDay } from "@/lib/brands/types";

/** The numbers on the admin desk's first page. Each count fails on its own. */

async function safe(query: PromiseLike<{ count: number | null; error: unknown }>, what: string): Promise<number | null> {
  try {
    const { count, error } = await query;
    if (error) throw error;
    return count ?? 0;
  } catch (error) {
    console.error(`admin overview: could not count ${what}`, error);
    return null;
  }
}

export type Overview = {
  articleDrafts: number | null;
  insightDrafts: number | null;
  publishedWeek: number | null;
  malayNeedsLook: number | null;
  brandsOn: number | null;
  callsToday: number | null;
};

export async function readOverview(now: Date): Promise<Overview> {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const today = malaysiaDay(now);
  const callsToday = (async () => {
    try {
      const { data, error } = await serviceClient().from("api_usage").select("calls").eq("day", today);
      if (error) throw error;
      return (data ?? []).reduce((s, r) => s + Number(r.calls), 0);
    } catch (error) {
      console.error("admin overview: could not read usage", error);
      return null;
    }
  })();
  const db = serviceClient();
  const head = (table: string) => db.from(table).select("id", { count: "exact", head: true });
  const [articleDrafts, insightDrafts, pubA, pubI, msA, msI, brandsOn, calls] = await Promise.all([
    safe(head("articles").eq("status", "draft"), "article drafts"),
    safe(head("insights").eq("status", "draft"), "insight drafts"),
    safe(head("articles").eq("status", "published").gte("published_at", weekAgo), "articles published"),
    safe(head("insights").eq("status", "published").gte("published_at", weekAgo), "insights published"),
    safe(head("articles").in("ms_status", ["failed", "stale"]), "articles to check"),
    safe(head("insights").in("ms_status", ["failed", "stale"]), "insights to check"),
    safe(head("brands").eq("active", true).or(`expires_on.is.null,expires_on.gte.${today}`), "brands"),
    callsToday,
  ]);
  const sum = (a: number | null, b: number | null) => (a === null || b === null ? null : a + b);
  return {
    articleDrafts,
    insightDrafts,
    publishedWeek: sum(pubA, pubI),
    malayNeedsLook: sum(msA, msI),
    brandsOn,
    callsToday: calls,
  };
}
