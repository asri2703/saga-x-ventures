/** The bell's count as shown: nothing at zero, the number up to 99, then "99+". Pure. */
export function badgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) return null;
  return count > 99 ? "99+" : String(Math.floor(count));
}

/** Alerts newer than the moment this browser last opened the list (all of them if never). */
export function unreadCount(alerts: { created_at: string }[], seenAt: string): number {
  if (!seenAt) return alerts.length;
  const seen = Date.parse(seenAt);
  if (Number.isNaN(seen)) return alerts.length;
  return alerts.filter((a) => Date.parse(a.created_at) > seen).length;
}
