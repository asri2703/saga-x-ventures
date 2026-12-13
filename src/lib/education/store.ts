import { serviceClient } from "@/lib/supabase";
import type { EducationBody, Guide, MsStatus } from "./topics";

/**
 * Reading and writing education guides.
 *
 * Ordering is deliberately not done here. Rows come back by topic and
 * position so the database does the sorting it is good at, but the grouping
 * that makes /learn a learning section is `byTopic` in topics.ts, where it
 * is pure and tested — a guide filed under a topic that no longer exists has
 * to disappear from the page, and that is a decision, not a query.
 */

const COLUMNS =
  "id, slug, topic, sort_order, title, body, notes, image_url, image_prompt, image_alt, image_model, image_source, image_credit, image_link, title_ms, body_ms, image_alt_ms, ms_status, ms_updated_at, status, created_at, updated_at, published_at";

export async function listGuides(
  opts: {
    publishedOnly?: boolean;
    limit?: number;
    /** Only these, for a brand that may see only what it was sent. */
    ids?: string[];
    /** Only what changed since, for a brand syncing from a cursor. */
    updatedSince?: Date;
  } = {},
): Promise<Guide[]> {
  let query = serviceClient()
    .from("education")
    .select(COLUMNS)
    .order("topic", { ascending: true })
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (opts.publishedOnly) query = query.eq("status", "published");
  if (opts.ids) query = query.in("id", opts.ids);
  if (opts.updatedSince) query = query.gt("updated_at", opts.updatedSince.toISOString());
  const { data, error } = await query.limit(opts.limit ?? 200);
  if (error) throw error;
  return (data ?? []) as Guide[];
}

export async function readGuide(id: string): Promise<Guide | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await serviceClient().from("education").select(COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Guide | null) ?? null;
}

/** A published guide by its URL. The pattern is the same one articles validate. */
export async function readPublishedBySlug(slug: string): Promise<Guide | null> {
  if (!/^[a-z0-9-]{1,90}$/.test(slug)) return null;
  const { data, error } = await serviceClient()
    .from("education")
    .select(COLUMNS)
    .eq("slug", slug)
    .eq("status", "published")
    .maybeSingle();
  if (error) throw error;
  return (data as Guide | null) ?? null;
}

/**
 * Starts a guide. Returns null when the slug is taken, rather than throwing:
 * two guides cannot share a URL, and the desk should say so plainly instead
 * of showing an error page.
 */
export async function createGuide(row: {
  slug: string;
  topic: string;
  title: string;
  body: EducationBody;
  sort_order?: number;
  /** Asri's rough points, kept so the guide can be redrafted without retyping them. */
  notes?: string | null;
  image_prompt?: string | null;
  image_alt?: string | null;
}): Promise<string | null> {
  const { data, error } = await serviceClient().from("education").insert(row).select("id").single();
  if (error) {
    if ((error as { code?: string }).code === "23505") return null;
    throw error;
  }
  return data.id as string;
}

export async function updateGuide(
  id: string,
  patch: Partial<Pick<Guide, "title" | "body" | "topic" | "sort_order" | "slug" | "image_alt" | "notes">>,
): Promise<void> {
  const { error } = await serviceClient()
    .from("education")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

/**
 * The Malay version. `ms_status` is what decides whether a reader ever sees
 * it: `hasMalay()` shows `ready` and `stale` and withholds `pending` and
 * `failed`, so half-finished writing cannot reach a brand's site.
 */
export async function saveMalay(
  id: string,
  patch: { title_ms: string | null; body_ms: EducationBody | null; image_alt_ms?: string | null; ms_status: MsStatus },
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await serviceClient()
    .from("education")
    .update({ ...patch, ms_updated_at: now, updated_at: now })
    .eq("id", id);
  if (error) throw error;
}

/**
 * Publishes or withdraws a guide.
 *
 * Withdrawing clears `published_at`, as it does for an article. What it does
 * NOT do is tell the brands: that is `setSendings` in brands/publications.ts,
 * where a withdrawal is recorded rather than erased because a brand holds its
 * own copy and only learns to drop a piece by being told.
 */
export async function setGuideStatus(id: string, status: Guide["status"]): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await serviceClient()
    .from("education")
    .update({ status, updated_at: now, published_at: status === "published" ? now : null })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteGuide(id: string): Promise<void> {
  const { error } = await serviceClient().from("education").delete().eq("id", id);
  if (error) throw error;
}

/** Whether a slug is free, for the desk to check before it saves. */
export async function slugTaken(slug: string, exceptId?: string): Promise<boolean> {
  let query = serviceClient().from("education").select("id").eq("slug", slug);
  if (exceptId) query = query.neq("id", exceptId);
  const { data, error } = await query.limit(1);
  if (error) throw error;
  return (data ?? []).length > 0;
}
