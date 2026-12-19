import { serviceClient } from "@/lib/supabase";
import { listBrands } from "@/lib/brands/store";
import { malaysiaDay } from "@/lib/brands/types";
import { eligible, setSendings } from "@/lib/brands/publications";
import { justReleased } from "@/lib/macro/calendar";
import { readFeed } from "@/lib/terminal/store";
import { listArticles, setArticleStatus, storiesWithArticles, updateArticle } from "./store";
import { LOOKBACK_HOURS, pickStory } from "./morning";
import { draftFromStory } from "./pipeline";
import { shareArticle } from "@/lib/social/share";
import { checkArticle, plainDirectionPatch } from "./checks";

/**
 * Auto-publish: the day's articles go out without waiting on Asri.
 *
 * Three slots, agreed with Asri on 18 Dec 2026, at most three a day:
 *
 *  - morning, 8 AM Malaysia time: the draft the morning job (morning.ts)
 *    wrote at 6:50, or a fresh one if it wrote none;
 *  - evening, 8 PM: a fresh article on the strongest story of the day that
 *    has none yet, before New York opens;
 *  - data: on NFP, CPI and FOMC days, one more soon after the release, once
 *    the wire has carried it (checked every 15 minutes, 30 to 120 minutes
 *    after the release).
 *
 * Articles are published in English; Mastery reads /api/v1/en only. A
 * Malay copy is still made for any brand that asks /api/v1/ms, but it never
 * holds an article back.
 *
 * Each candidate runs the checks in checks.ts. Only when the switch is on
 * and every check passes is it published and sent to the chosen brands.
 * Mastery Signal picks it up from the API on its next sync and posts it to
 * social from there. The morning job itself still never publishes.
 *
 * It fails closed. The switch is off until Asri turns it on at the desk;
 * ARTICLE_AUTOPUBLISH_OFF stops it whatever the switch says; a settings
 * table that cannot be read counts as off. A draft that fails a check stays
 * a draft on the desk with the reasons logged, exactly as before.
 */

export type AutopublishSettings = {
  enabled: boolean;
  dailyCap: number;
  brandIds: string[];
};

export const OFF: AutopublishSettings = { enabled: false, dailyCap: 3, brandIds: [] };

/** The kill switch: any non-empty value other than 0/false stops every run. */
export function killed(env: string | undefined): boolean {
  const v = (env ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false" && v !== "no";
}

export type Outcome = "published" | "held" | "skipped" | "failed";

export const SLOTS = ["morning", "evening", "data"] as const;
export type Slot = (typeof SLOTS)[number];

export function isSlot(v: string | null): v is Slot {
  return (SLOTS as readonly string[]).includes(v ?? "");
}

/** The releases that earn a data-day article. */
export const DATA_KINDS = ["jobs", "cpi", "fomc"] as const;
/** Minutes after a release in which the data slot looks for the story. */
export const DATA_WINDOW = { from: 30, to: 120 } as const;

/** The big release whose window is open now, if any. Pure. */
export function openRelease<E extends { kind: string; at: Date }>(released: E[], now: Date): E | null {
  const t = now.getTime();
  return (
    released.find(
      (e) =>
        (DATA_KINDS as readonly string[]).includes(e.kind) &&
        t - e.at.getTime() >= DATA_WINDOW.from * 60_000 &&
        t - e.at.getTime() <= DATA_WINDOW.to * 60_000,
    ) ?? null
  );
}

export type Gate = { go: true } | { go: false; reasons: string[]; quiet: boolean };

/**
 * Whether a slot may run at all, before anything is written. Pure, so every
 * way of saying no is tested. The switches come first. `quiet` means the
 * no is routine (switched off, already done) and not worth a log row.
 */
export function gate(input: {
  kill: string | undefined;
  settings: AutopublishSettings;
  publishedToday: number;
  slotDone: boolean;
}): Gate {
  if (killed(input.kill)) return { go: false, reasons: ["ARTICLE_AUTOPUBLISH_OFF is set."], quiet: true };
  if (!input.settings.enabled) return { go: false, reasons: ["Auto-publish is switched off."], quiet: true };
  if (input.slotDone) return { go: false, reasons: ["This slot has already published today."], quiet: true };
  if (input.publishedToday >= input.settings.dailyCap) {
    return { go: false, reasons: [`Today's cap of ${input.settings.dailyCap} is reached.`], quiet: false };
  }
  return { go: true };
}

/** After the gate: a candidate that failed a check is held, else it goes out. */
export function verdict(checks: string[]): { outcome: "held"; reasons: string[] } | { outcome: "publish" } {
  return checks.length > 0 ? { outcome: "held", reasons: checks } : { outcome: "publish" };
}

/** The brands a piece goes to: the chosen ones that may take articles, or every one that may. */
export function targets<B extends { id: string }>(allowed: B[], chosen: string[]): B[] {
  if (chosen.length === 0) return allowed;
  const wanted = new Set(chosen);
  return allowed.filter((b) => wanted.has(b.id));
}

// ---- Storage -------------------------------------------------------------

/** The switch as stored, and whether the table could be read at all. */
export async function readSettingsState(): Promise<{ settings: AutopublishSettings; ready: boolean }> {
  try {
    const { data, error } = await serviceClient()
      .from("content_settings")
      .select("article_autopublish, article_daily_cap, article_brand_ids")
      .eq("id", 1)
      .maybeSingle();
    if (error) return { settings: OFF, ready: false };
    if (!data) return { settings: OFF, ready: true };
    return {
      ready: true,
      settings: {
        enabled: data.article_autopublish === true,
        dailyCap: Math.min(3, Math.max(1, Number(data.article_daily_cap) || 3)),
        brandIds: Array.isArray(data.article_brand_ids) ? (data.article_brand_ids as string[]) : [],
      },
    };
  } catch {
    return { settings: OFF, ready: false };
  }
}

/** The switch, or OFF when it cannot be read: the job fails closed. */
export async function readSettings(): Promise<AutopublishSettings> {
  return (await readSettingsState()).settings;
}

export async function saveSettings(s: AutopublishSettings): Promise<void> {
  const { error } = await serviceClient()
    .from("content_settings")
    .upsert({
      id: 1,
      article_autopublish: s.enabled,
      article_daily_cap: Math.min(3, Math.max(1, Math.round(s.dailyCap))),
      article_brand_ids: s.brandIds,
      updated_at: new Date().toISOString(),
    });
  if (error) throw error;
}

export type LogRow = { ran_at: string; day: string; slot: string; article_id: string | null; outcome: Outcome; reasons: string[] };

export async function readLog(limit = 10): Promise<LogRow[]> {
  try {
    const { data, error } = await serviceClient()
      .from("autopublish_log")
      .select("ran_at, day, slot, article_id, outcome, reasons")
      .order("ran_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as LogRow[];
  } catch {
    return [];
  }
}

async function log(day: string, slot: Slot, articleId: string | null, outcome: Outcome, reasons: string[]): Promise<void> {
  const { error } = await serviceClient().from("autopublish_log").insert({ day, slot, article_id: articleId, outcome, reasons });
  if (error) console.error("autopublish: could not write the log", JSON.stringify(error));
}

/** Of these article ids, the ones this job published. Empty when the log cannot be read. */
export async function autoPublishedAmong(ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  try {
    const { data, error } = await serviceClient()
      .from("autopublish_log")
      .select("article_id")
      .eq("outcome", "published")
      .in("article_id", ids);
    if (error) return new Set();
    return new Set((data ?? []).map((r) => String(r.article_id)));
  } catch {
    return new Set();
  }
}

/** Published today, in all slots and in this one. */
async function publishedToday(day: string, slot: Slot): Promise<{ all: number; slot: boolean }> {
  const { data, error } = await serviceClient()
    .from("autopublish_log")
    .select("slot")
    .eq("day", day)
    .eq("outcome", "published");
  if (error) throw error;
  const rows = data ?? [];
  return { all: rows.length, slot: rows.some((r) => r.slot === slot) };
}

/** The morning job's draft for today, still a draft. */
async function morningDraft(day: string): Promise<string | null> {
  const { data, error } = await serviceClient()
    .from("articles")
    .select("id")
    .eq("prepared_for", day)
    .eq("status", "draft")
    .maybeSingle();
  if (error) throw error;
  return data ? String(data.id) : null;
}

/** Writes a fresh draft from the strongest story nobody has written, or says why not. */
async function freshDraft(slot: Slot, now: Date, since: Date): Promise<{ id: string } | { why: string; quiet: boolean }> {
  const stories = await readFeed({ since, minImpact: "medium", limit: 30 });
  // On a data day, the release's own story comes first.
  const data = slot === "data" ? stories.filter((s) => s.category === "us-data" || s.category === "fed") : [];
  const pool = data.length > 0 ? data : stories;
  const written = pool.length > 0 ? await storiesWithArticles(pool.map((s) => s.id)) : new Set<string>();
  const story = pickStory(pool, written);
  if (!story) {
    return {
      why: slot === "data" ? "The wire has no story on the release yet." : "Nothing on the wire worth an article, or every story already has one.",
      quiet: slot === "data",
    };
  }
  const draft = await draftFromStory(story.id);
  return draft.ok ? { id: draft.id } : { why: draft.error, quiet: false };
}

// ---- The run -------------------------------------------------------------

export type RunResult = { day: string; slot: Slot; outcome: Outcome; articleId: string | null; reasons: string[]; sentTo: number };

/**
 * A slot of today's that held its draft, when that draft has been edited
 * since (by Asri on the desk, or fixed by hand) and the slot has published
 * nothing yet. Pure, so the rule is tested.
 */
export function heldToRetry(
  log: Pick<LogRow, "ran_at" | "slot" | "article_id" | "outcome">[],
  drafts: { id: string; status: string; updated_at: string }[],
): { slot: Slot; articleId: string } | null {
  for (const slot of ["morning", "evening"] as const) {
    const rows = log.filter((r) => r.slot === slot).sort((a, b) => a.ran_at.localeCompare(b.ran_at));
    if (rows.some((r) => r.outcome === "published")) continue;
    const last = rows[rows.length - 1];
    if (!last || last.outcome !== "held" || !last.article_id) continue;
    const draft = drafts.find((d) => d.id === last.article_id);
    if (draft && draft.status === "draft" && new Date(draft.updated_at).getTime() > new Date(last.ran_at).getTime()) {
      return { slot, articleId: draft.id };
    }
  }
  return null;
}

async function heldToRetryToday(day: string): Promise<{ slot: Slot; articleId: string } | null> {
  const { data, error } = await serviceClient()
    .from("autopublish_log")
    .select("ran_at, slot, article_id, outcome")
    .eq("day", day);
  if (error || !data || data.length === 0) return null;
  const ids = [...new Set(data.map((r) => r.article_id).filter((x): x is string => typeof x === "string"))];
  if (ids.length === 0) return null;
  const { data: drafts, error: e2 } = await serviceClient().from("articles").select("id, status, updated_at").in("id", ids);
  if (e2 || !drafts) return null;
  return heldToRetry(data as LogRow[], drafts as { id: string; status: string; updated_at: string }[]);
}

export async function runAutopublish(
  slot: Slot,
  now: Date = new Date(),
  opts: { articleId?: string } = {},
): Promise<RunResult> {
  const day = malaysiaDay(now);
  const kill = process.env.ARTICLE_AUTOPUBLISH_OFF;
  const done = (outcome: Outcome, articleId: string | null, reasons: string[], sentTo = 0): RunResult => ({
    day,
    slot,
    outcome,
    articleId,
    reasons,
    sentTo,
  });

  // The switches first: when off, nothing else is read, written or logged.
  const settings = killed(kill) ? OFF : await readSettings();
  if (killed(kill) || !settings.enabled) {
    const g = gate({ kill, settings, publishedToday: 0, slotDone: false });
    return done("skipped", null, g.go ? [] : g.reasons);
  }

  let release: { kind: string; at: Date } | null = null;
  if (slot === "data") {
    release = openRelease(justReleased(now, DATA_WINDOW.to / 60), now);
    if (!release) {
      // Between releases, the 15-minute run gives a held slot of today a
      // second chance once its draft has been fixed, so a held 8 AM article
      // does not wait for the next day (19 Dec 2026).
      const retry = await heldToRetryToday(day).catch(() => null);
      if (retry) return runAutopublish(retry.slot, now, { articleId: retry.articleId });
      return done("skipped", null, ["No NFP, CPI or FOMC release in the window."]);
    }
  }

  let articleId: string | null = null;
  try {
    const today = await publishedToday(day, slot);
    const g = gate({ kill, settings, publishedToday: today.all, slotDone: today.slot });
    if (!g.go) {
      if (!g.quiet) await log(day, slot, null, "skipped", g.reasons);
      return done("skipped", null, g.reasons);
    }

    articleId = opts.articleId ?? (slot === "morning" ? await morningDraft(day) : null);
    if (!articleId) {
      const since =
        slot === "data" && release
          ? new Date(release.at.getTime() - 10 * 60_000)
          : new Date(now.getTime() - (slot === "morning" ? LOOKBACK_HOURS : 12) * 3_600_000);
      const fresh = await freshDraft(slot, now, since);
      if ("why" in fresh) {
        if (!fresh.quiet) await log(day, slot, null, "skipped", [fresh.why]);
        return done("skipped", null, [fresh.why]);
      }
      articleId = fresh.id;
    }

    let [draft] = await listArticles({ ids: [articleId], limit: 1 });
    if (!draft) throw new Error("The draft vanished");
    // "Bullish" or "bearish" alone is no reason to hold the day's article:
    // say it in plain words and check the draft as it now reads.
    const plain = plainDirectionPatch(draft);
    if (plain) {
      await updateArticle(articleId, plain);
      [draft] = await listArticles({ ids: [articleId], limit: 1 });
      if (!draft) throw new Error("The draft vanished");
      console.info(`autopublish: made "bullish"/"bearish" plain in "${draft.title}"`);
    }
    const recent = await listArticles({ publishedOnly: true, limit: 30 });
    const v = verdict(checkArticle(draft, { recent }));
    if (v.outcome === "held") {
      await log(day, slot, articleId, "held", v.reasons);
      return done("held", articleId, v.reasons);
    }

    const brands = targets(eligible(await listBrands(), "articles", now), settings.brandIds);
    if (brands.length === 0) {
      const reasons = ["No brand may take articles, so there is nowhere to send it."];
      await log(day, slot, articleId, "held", reasons);
      return done("held", articleId, reasons);
    }
    await setArticleStatus(articleId, "published");
    await setSendings("article", articleId, brands.map((b) => b.id), []);
    await log(day, slot, articleId, "published", []);
    // To social at the same moment, with its card (Buffer). Never throws;
    // the article is out either way.
    await shareArticle({ ...draft, published_at: new Date().toISOString() });
    return done("published", articleId, [], brands.length);
  } catch (error) {
    console.error("autopublish: the run failed", error instanceof Error ? error.message : JSON.stringify(error));
    const reasons = ["The run failed part way; check the article on the desk."];
    await log(day, slot, articleId, "failed", reasons).catch(() => undefined);
    return done("failed", articleId, reasons);
  }
}
