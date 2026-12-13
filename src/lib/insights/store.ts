import { serviceClient } from "@/lib/supabase";
import type { Direction, Insight, InsightBody, Language } from "./topics";

const COLUMNS =
  "id, topic, direction, prepared_for, language, notes, title, body, model, image_url, image_prompt, image_alt, image_source, image_credit, image_link, title_ms, body_ms, image_alt_ms, ms_status, ms_updated_at, social_caption, status, created_at, updated_at, published_at";

export async function listInsights(
  opts: {
    publishedOnly?: boolean;
    limit?: number;
    /** Only these, for a brand that may see only what it was sent. */
    ids?: string[];
    /** Only what changed since, for a brand syncing from a cursor. */
    updatedSince?: Date;
  } = {},
): Promise<Insight[]> {
  let query = serviceClient().from("insights").select(COLUMNS).order("created_at", { ascending: false });
  if (opts.publishedOnly) query = query.eq("status", "published");
  if (opts.ids) query = query.in("id", opts.ids);
  if (opts.updatedSince) query = query.gt("updated_at", opts.updatedSince.toISOString());
  const { data, error } = await query.limit(opts.limit ?? 50);
  if (error) throw error;
  return (data ?? []) as Insight[];
}

export async function readInsight(id: string): Promise<Insight | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await serviceClient().from("insights").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Insight | null) ?? null;
}

export async function createDraft(row: {
  topic: string;
  direction: Direction | null;
  language: Language;
  notes: string | null;
  title: string;
  body: InsightBody;
  context: unknown;
  model: string;
  /** The release instant this was prepared for; null when Asri wrote it himself. */
  prepared_for?: string | null;
}): Promise<string> {
  const { data, error } = await serviceClient().from("insights").insert(row).select("id").single();
  if (error) throw error;
  return data.id as string;
}

/**
 * The call, once Asri makes it on a prepared draft: the direction, his
 * notes, and the body with the prediction section appended.
 *
 * Conditional on direction still being null, so two taps on a slow
 * connection cannot write two different calls — the second finds nothing
 * to update and says so.
 */
export async function setCall(
  id: string,
  direction: Direction,
  notes: string | null,
  body: InsightBody,
): Promise<boolean> {
  const { data, error } = await serviceClient()
    .from("insights")
    .update({ direction, notes, body, updated_at: new Date().toISOString() })
    .eq("id", id)
    .is("direction", null)
    .select("id");
  if (error) throw error;
  return (data ?? []).length > 0;
}

export async function updateInsight(id: string, patch: { title: string; body: InsightBody; social_caption?: string | null }): Promise<void> {
  const { error } = await serviceClient()
    .from("insights")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function setStatus(id: string, status: Insight["status"]): Promise<void> {
  const now = new Date().toISOString();
  let query = serviceClient()
    .from("insights")
    .update({ status, updated_at: now, published_at: status === "published" ? now : null })
    .eq("id", id);
  // Publishing needs a call. The form hides the button without one, but a
  // request can be sent without the form, and brands would get an insight
  // whose prediction box is empty.
  if (status === "published") query = query.not("direction", "is", null);
  const { error } = await query;
  if (error) throw error;
}

export async function deleteInsight(id: string): Promise<void> {
  const { error } = await serviceClient().from("insights").delete().eq("id", id);
  if (error) throw error;
}
