import { serviceClient } from "@/lib/supabase";

export type OutletStats = { outlet: string; day: number; week: number; relevant: number; last: string | null };

/**
 * Headlines each outlet gave the wire in the last day and week, how many the
 * screen kept, and when it last filed. For the admin's Sources page.
 */
export async function readOutletStats(now: Date): Promise<Map<string, OutletStats>> {
  const weekAgo = new Date(now.getTime() - 7 * 86_400_000).toISOString();
  const dayAgo = now.getTime() - 86_400_000;
  const out = new Map<string, OutletStats>();
  for (let from = 0; from < 20_000; from += 1000) {
    const { data, error } = await serviceClient()
      .from("terminal_news")
      .select("outlet, published_at, relevant")
      .gte("published_at", weekAgo)
      .order("published_at", { ascending: false })
      .range(from, from + 999);
    if (error) throw error;
    for (const r of data ?? []) {
      const outlet = (r.outlet as string) || "Unknown";
      const s = out.get(outlet) ?? { outlet, day: 0, week: 0, relevant: 0, last: null };
      s.week += 1;
      if (Date.parse(r.published_at as string) >= dayAgo) s.day += 1;
      if (r.relevant) s.relevant += 1;
      if (!s.last || (r.published_at as string) > s.last) s.last = r.published_at as string;
      out.set(outlet, s);
    }
    if (!data || data.length < 1000) break;
  }
  return out;
}
