import type { UsageRow } from "./store";

/** Totals for the usage pages, from the per-day rows. Pure, so it is tested. */
export function summariseUsage(rows: Pick<UsageRow, "brand_id" | "day" | "endpoint" | "calls">[]) {
  const byEndpoint = new Map<string, number>();
  const byDay = new Map<string, number>();
  const byBrand = new Map<string, number>();
  let total = 0;
  for (const r of rows) {
    total += r.calls;
    byEndpoint.set(r.endpoint, (byEndpoint.get(r.endpoint) ?? 0) + r.calls);
    byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.calls);
    byBrand.set(r.brand_id, (byBrand.get(r.brand_id) ?? 0) + r.calls);
  }
  const sorted = (m: Map<string, number>) => [...m.entries()].sort((a, b) => b[1] - a[1]);
  return {
    total,
    byEndpoint: sorted(byEndpoint).map(([endpoint, calls]) => ({ endpoint, calls })),
    byDay: [...byDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([day, calls]) => ({ day, calls })),
    byBrand: sorted(byBrand).map(([brandId, calls]) => ({ brandId, calls })),
  };
}

/** The first Malaysian day of a window ending today, `days` long. */
export function windowStart(days: number, now: Date = new Date()): string {
  return new Date(now.getTime() + 8 * 3_600_000 - (days - 1) * 86_400_000).toISOString().slice(0, 10);
}
