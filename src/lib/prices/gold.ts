import { serviceClient } from "@/lib/supabase";
import type { Bar } from "@/lib/pictures/chart";

/**
 * Gold's 15-minute closes, sent from the MT5 terminal by
 * mt5/SagaGoldPrices.mq5. They exist for one reason: so an article's
 * picture can be a real chart of what gold did around the story, drawn by
 * HQ itself, rather than an AI render or someone else's photo.
 */

export const MAX_BARS_PER_POST = 500;
export const KEEP_DAYS = 14;

export type PriceReport = { symbol: string; bars: { t: number; c: number }[] };

/** Reads what the EA posted; anything odd is refused by name for its journal. */
export function parsePrices(body: unknown): { ok: true; report: PriceReport } | { ok: false; reason: string } {
  const b = body as { symbol?: unknown; bars?: unknown };
  if (typeof b?.symbol !== "string" || !/^[A-Z0-9.]{3,16}$/i.test(b.symbol)) return { ok: false, reason: "symbol" };
  if (!Array.isArray(b.bars) || b.bars.length === 0 || b.bars.length > MAX_BARS_PER_POST) return { ok: false, reason: "bars" };
  const bars: { t: number; c: number }[] = [];
  for (const raw of b.bars as { t?: unknown; c?: unknown }[]) {
    const t = Number(raw?.t);
    const c = Number(raw?.c);
    // Unix seconds after 2020, a positive price.
    if (!Number.isInteger(t) || t < 1_577_836_800 || !Number.isFinite(c) || c <= 0) return { ok: false, reason: "bar" };
    bars.push({ t, c });
  }
  // The broker may name it XAUUSD.m or GOLD; it is stored as XAUUSD.
  return { ok: true, report: { symbol: "XAUUSD", bars } };
}

export async function storePrices(report: PriceReport): Promise<void> {
  const rows = report.bars.map((b) => ({ symbol: report.symbol, t: new Date(b.t * 1000).toISOString(), c: b.c }));
  const db = serviceClient().from("gold_prices");
  const { error } = await db.upsert(rows, { onConflict: "symbol,t" });
  if (error) throw error;
  const { error: pruneError } = await serviceClient()
    .from("gold_prices")
    .delete()
    .lt("t", new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString());
  if (pruneError) console.error("prices: could not prune", JSON.stringify(pruneError));
}

/** The closes in a window, oldest first. Empty when none, or when the table is not there yet. */
export async function goldBars(from: Date, to: Date): Promise<Bar[]> {
  try {
    const { data, error } = await serviceClient()
      .from("gold_prices")
      .select("t, c")
      .eq("symbol", "XAUUSD")
      .gte("t", from.toISOString())
      .lte("t", to.toISOString())
      .order("t", { ascending: true })
      .limit(1000);
    if (error) return [];
    return (data ?? []).map((r) => ({ t: String(r.t), c: Number(r.c) }));
  } catch {
    return [];
  }
}
