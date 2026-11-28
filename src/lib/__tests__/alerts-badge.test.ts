import { describe, expect, it } from "vitest";
import { badgeLabel, unreadCount } from "../alerts/badge";

describe("badgeLabel", () => {
  it("shows nothing at zero or for nonsense", () => {
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(-3)).toBeNull();
    expect(badgeLabel(Number.NaN)).toBeNull();
  });
  it("shows the number up to 99", () => {
    expect(badgeLabel(1)).toBe("1");
    expect(badgeLabel(42)).toBe("42");
    expect(badgeLabel(99)).toBe("99");
  });
  it("caps at 99+", () => {
    expect(badgeLabel(100)).toBe("99+");
    expect(badgeLabel(250)).toBe("99+");
  });
});

describe("unreadCount", () => {
  const alerts = [
    { created_at: "2026-11-28T10:00:00.000Z" },
    { created_at: "2026-11-28T08:00:00.000Z" },
    { created_at: "2026-11-27T22:00:00.000Z" },
  ];
  it("counts everything before the list was ever opened", () => {
    expect(unreadCount(alerts, "")).toBe(3);
  });
  it("counts only what came after the last look", () => {
    expect(unreadCount(alerts, "2026-11-28T09:00:00.000Z")).toBe(1);
    expect(unreadCount(alerts, "2026-11-28T11:00:00.000Z")).toBe(0);
  });
  it("compares times, not text, so offsets do not matter", () => {
    expect(unreadCount(alerts, "2026-11-28T17:00:00+08:00")).toBe(1);
  });
});
