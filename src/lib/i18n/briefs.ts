import { serviceClient } from "@/lib/supabase";
import type { Brief } from "@/lib/terminal/brief";
import { translateBrief } from "./translate";

/**
 * Malay briefs for the wire, made the first time a Malay brand asks for a
 * story and kept on the row. At most `budget` are made per request so a
 * cold cache never makes a brand wait long; the rest follow on later calls.
 */
export async function malayBriefs(
  items: { id: string; brief: Brief | null }[],
  budget = 8,
): Promise<Map<string, Brief>> {
  const out = new Map<string, Brief>();
  const ids = items.filter((i) => i.brief).map((i) => i.id);
  if (ids.length === 0) return out;
  const db = serviceClient();
  const { data, error } = await db.from("terminal_news").select("id, brief_ms").in("id", ids);
  if (error) throw error;
  for (const r of data ?? []) if (r.brief_ms) out.set(r.id as string, r.brief_ms as Brief);

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return out;
  const missing = items.filter((i) => i.brief && !out.has(i.id)).slice(0, budget);
  await Promise.all(
    missing.map(async (item) => {
      try {
        const ms = await translateBrief(item.brief as Brief, apiKey);
        if (!ms) return;
        out.set(item.id, ms);
        await db.from("terminal_news").update({ brief_ms: ms }).eq("id", item.id);
      } catch (e) {
        console.error("i18n: could not translate a brief", e);
      }
    }),
  );
  return out;
}
