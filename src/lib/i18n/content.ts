import { serviceClient } from "@/lib/supabase";
import { ARTICLE_HEADINGS_MS, INSIGHT_HEADINGS_MS, headingMap } from "./headings";
import { translateToMalay, type Translatable } from "./translate";

/**
 * Makes and stores the Malay version of an article, an insight or an
 * education guide. Called right after a draft is written, and again when Asri
 * asks for it. A failure leaves ms_status "failed" with the English
 * untouched, so he can retry.
 */

export type Kind = "article" | "insight" | "education";
const TABLE: Record<Kind, string> = { article: "articles", insight: "insights", education: "education" };

/**
 * Where a kind keeps its lead paragraph.
 *
 * Insights call it `summary`; articles and guides call it `dek`. Getting this
 * wrong is silent: the row saves, nothing throws, and the piece publishes
 * with an empty summary. Hence one function, tested, rather than a ternary
 * written out at each of the three places that needs it.
 */
export function malayBody(
  kind: Kind,
  lead: string,
  sections: { heading: string; text: string }[],
): { dek: string; sections: typeof sections } | { summary: string; sections: typeof sections } {
  return kind === "insight" ? { summary: lead, sections } : { dek: lead, sections };
}

type Row = {
  title: string;
  body: { dek?: string; summary?: string; sections: { heading: string; text: string }[] };
  image_alt: string | null;
};

function toTranslatable(kind: Kind, row: Row): Translatable {
  return {
    title: row.title,
    lead: (kind === "insight" ? row.body.summary : row.body.dek) ?? "",
    sections: row.body.sections,
    alt: row.image_alt,
  };
}

async function setStatus(kind: Kind, id: string, status: "pending" | "failed"): Promise<void> {
  await serviceClient().from(TABLE[kind]).update({ ms_status: status }).eq("id", id);
}

/** Returns a message for Asri when it could not be done, else null. */
export async function makeMalay(kind: Kind, id: string): Promise<string | null> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return "ANTHROPIC_API_KEY is not set here, so the Malay version cannot be made.";
  const db = serviceClient();
  const { data, error } = await db.from(TABLE[kind]).select("title, body, image_alt").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) return "That item no longer exists.";
  const source = toTranslatable(kind, data as Row);
  // A guide's headings are Asri's own words, so there is no fixed map to
  // hold them steady — the translator is given a free hand on them.
  const known = kind === "article" ? ARTICLE_HEADINGS_MS : kind === "insight" ? INSIGHT_HEADINGS_MS : {};

  await setStatus(kind, id, "pending");
  try {
    const ms = await translateToMalay(source, headingMap(source.sections, known), apiKey);
    if (!ms) {
      await setStatus(kind, id, "failed");
      return "The Malay version came back incomplete. Try again.";
    }
    const body = malayBody(kind, ms.lead, ms.sections);
    const { error: saveError } = await db
      .from(TABLE[kind])
      .update({ title_ms: ms.title, body_ms: body, image_alt_ms: ms.alt, ms_status: "ready", ms_updated_at: new Date().toISOString() })
      .eq("id", id);
    if (saveError) throw saveError;
    return null;
  } catch (e) {
    console.error(`i18n: could not translate ${kind} ${id}`, e);
    await setStatus(kind, id, "failed");
    return "The Malay version could not be made just now. Try again.";
  }
}

/** Asri's own edit of the Malay text. */
export async function saveMalay(
  kind: Kind,
  id: string,
  ms: { title: string; lead: string; sections: { heading: string; text: string }[]; alt: string | null },
): Promise<void> {
  const body = kind === "article" ? { dek: ms.lead, sections: ms.sections } : { summary: ms.lead, sections: ms.sections };
  const { error } = await serviceClient()
    .from(TABLE[kind])
    .update({ title_ms: ms.title, body_ms: body, image_alt_ms: ms.alt, ms_status: "ready", ms_updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

/** The English was edited: the Malay may no longer match it. */
export async function markMalayStale(kind: Kind, id: string): Promise<void> {
  await serviceClient().from(TABLE[kind]).update({ ms_status: "stale" }).eq("id", id).in("ms_status", ["ready"]);
}
