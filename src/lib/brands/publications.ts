import { serviceClient } from "@/lib/supabase";
import { brandAccess, type Brand, type Feature, type Lang } from "./types";

/**
 * Which brand was sent which piece.
 *
 * Publishing used to be one switch for everybody: a published article was
 * visible to every brand holding a key. That cannot hold once brands are
 * paying clients rather than one site of Asri's — one may buy gold coverage
 * and nothing else, another may be given a piece nobody else gets.
 *
 * So publishing is two decisions now: the piece is published, and it is sent
 * to the brands Asri ticks. A withdrawal is recorded rather than erased,
 * because a brand that already pulled a copy only learns to drop it by being
 * told; see `changedFor`.
 */

export type Kind = "article" | "insight" | "education";

const KINDS: Kind[] = ["article", "insight", "education"];

/**
 * Whether a string names a kind that can be sent to a brand.
 *
 * Every kind is a value in the `publications.kind` check constraint too; a
 * kind accepted here and missing there would be refused by the database at
 * the moment Asri taps Publish.
 */
export function isKind(v: string): v is Kind {
  return (KINDS as string[]).includes(v);
}

export type Sending = { brand_id: string; sent_at: string; removed_at: string | null };

/** The brands a piece may be sent to: on, in date, and licensed for this feed. */
export function eligible(brands: Brand[], feature: Feature, now: Date, lang: Lang = "en"): Brand[] {
  return brands.filter((brand) => {
    const access = brandAccess(brand, feature, lang, now);
    // The language is checked per call at the API, not here: a brand that
    // takes only Malay may still be sent an English piece, and will see it
    // on /api/v1/ms once the Malay is ready.
    return access === "ok" || access === "language";
  });
}

/**
 * What a form of tick-boxes means. `offered` is the list that was shown;
 * anything outside it is ignored, because a form can be posted by hand.
 */
export function split(offered: string[], ticked: string[]): { send: string[]; withdraw: string[] } {
  const wanted = new Set(ticked);
  return {
    send: offered.filter((id) => wanted.has(id)),
    withdraw: offered.filter((id) => !wanted.has(id)),
  };
}

const db = () => serviceClient().from("publications");

/** Where a piece stands with every brand it has ever been sent to. */
export async function sendingsFor(kind: Kind, contentId: string): Promise<Sending[]> {
  const { data, error } = await db()
    .select("brand_id, sent_at, removed_at")
    .eq("kind", kind)
    .eq("content_id", contentId);
  if (error) throw error;
  return (data ?? []) as Sending[];
}

/** Sends a piece to brands, and takes it back from the rest, in one go. */
export async function setSendings(
  kind: Kind,
  contentId: string,
  send: string[],
  withdraw: string[],
): Promise<void> {
  const now = new Date().toISOString();
  if (send.length > 0) {
    const { error } = await db().upsert(
      send.map((brand_id) => ({ kind, content_id: contentId, brand_id, sent_at: now, removed_at: null })),
      { onConflict: "kind,content_id,brand_id" },
    );
    if (error) throw error;
  }
  if (withdraw.length > 0) {
    // Only rows that are still live: a second withdrawal must not move the
    // date and make a brand fetch the same removal again.
    const { error } = await db()
      .update({ removed_at: now })
      .eq("kind", kind)
      .eq("content_id", contentId)
      .in("brand_id", withdraw)
      .is("removed_at", null);
    if (error) throw error;
  }
}

/** Takes a piece back from every brand. Unpublishing does this. */
export async function withdrawEverywhere(kind: Kind, contentId: string): Promise<void> {
  const { error } = await db()
    .update({ removed_at: new Date().toISOString() })
    .eq("kind", kind)
    .eq("content_id", contentId)
    .is("removed_at", null);
  if (error) throw error;
}

/** Forgets a piece entirely. Only for content that is being deleted. */
export async function forget(kind: Kind, contentId: string): Promise<void> {
  const { error } = await db().delete().eq("kind", kind).eq("content_id", contentId);
  if (error) throw error;
}

/** A piece a brand may see, and when it was sent there. */
export type Live = { id: string; sent_at: string };

/** What a brand is entitled to see right now. */
export async function liveFor(brandId: string, kind: Kind): Promise<Live[]> {
  const { data, error } = await db()
    .select("content_id, sent_at")
    .eq("brand_id", brandId)
    .eq("kind", kind)
    .is("removed_at", null);
  if (error) throw error;
  return (data ?? []).map((row) => ({ id: String(row.content_id), sent_at: String(row.sent_at) }));
}

/**
 * What a brand syncing from a cursor has not got yet.
 *
 * Two things make a piece new to a brand, and the obvious one is only half
 * of it: the text changed, or the piece was sent to this brand after its
 * last sync. A month-old article given to a brand today has not been edited
 * since, and a cursor that only watched `updated_at` would let it through
 * the net — the brand would never receive it at all.
 */
export function changedSince<T extends { id: string; updated_at: string }>(
  rows: T[],
  live: Live[],
  since: Date,
): T[] {
  const sent = new Map(live.map((l) => [l.id, new Date(l.sent_at).getTime()]));
  const after = since.getTime();
  return rows.filter((row) => new Date(row.updated_at).getTime() > after || (sent.get(row.id) ?? 0) > after);
}

/** Whether this one piece is live for this brand. */
export async function isLiveFor(brandId: string, kind: Kind, contentId: string): Promise<boolean> {
  const { count, error } = await db()
    .select("brand_id", { count: "exact", head: true })
    .eq("brand_id", brandId)
    .eq("kind", kind)
    .eq("content_id", contentId)
    .is("removed_at", null);
  if (error) throw error;
  return (count ?? 0) > 0;
}

/**
 * The same, for a brand syncing from a cursor: what it may hold, and what it
 * must drop. `removed` carries only withdrawals since the cursor — an older
 * one was reported to that brand already, and a brand that has never synced
 * has nothing to drop.
 */
export async function changedFor(
  brandId: string,
  kind: Kind,
  since: Date,
): Promise<{ live: Live[]; removed: string[] }> {
  const [live, gone] = await Promise.all([
    liveFor(brandId, kind),
    (async () => {
      const { data, error } = await db()
        .select("content_id, removed_at")
        .eq("brand_id", brandId)
        .eq("kind", kind)
        .not("removed_at", "is", null)
        .gt("removed_at", since.toISOString());
      if (error) throw error;
      return (data ?? []).map((row) => String(row.content_id));
    })(),
  ]);
  return { live, removed: gone };
}
