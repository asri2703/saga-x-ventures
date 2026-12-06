"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/hq-admin";
import { makeMalay, saveMalay, type Kind } from "@/lib/i18n/content";

/** The Malay version of an article, insight or guide: make it again, or save Asri's edit. */

export type MalayState = { error: string | null; note?: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

/** The desk section each kind is edited in, which is also its URL. */
const SECTION: Record<Kind, string> = { article: "articles", insight: "insights", education: "education" };

function target(form: FormData): { kind: Kind; id: string } | null {
  const kind = text(form, "kind");
  const id = text(form, "id");
  // The form is checked rather than trusted: a server action can be called
  // without the page that shows it.
  if (!(kind in SECTION) || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  return { kind: kind as Kind, id };
}

function refresh(kind: Kind, id: string) {
  const section = SECTION[kind];
  revalidatePath(`/apps/admin/${section}`);
  revalidatePath(`/apps/admin/${section}/${id}`);
}

export async function translateAgainAction(_prev: MalayState, form: FormData): Promise<MalayState> {
  await requireAdmin();
  const t = target(form);
  if (!t) return { error: "Something is missing. Reload the page." };
  const problem = await makeMalay(t.kind, t.id);
  refresh(t.kind, t.id);
  return problem ? { error: problem } : { error: null, note: "Malay version made from the latest English" };
}

export async function saveMalayAction(_prev: MalayState, form: FormData): Promise<MalayState> {
  await requireAdmin();
  const t = target(form);
  if (!t) return { error: "Something is missing. Reload the page." };
  const title = text(form, "title").trim().slice(0, 160);
  const lead = text(form, "lead").trim().slice(0, 800);
  const alt = text(form, "alt").trim().slice(0, 300) || null;
  const sections: { heading: string; text: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const heading = text(form, `heading_${i}`).trim().slice(0, 80);
    const body = text(form, `text_${i}`).trim().slice(0, 2500);
    if (heading && body) sections.push({ heading, text: body });
  }
  if (!title || !lead || sections.length === 0) return { error: "Tajuk, ringkasan dan sekurang-kurangnya satu bahagian diperlukan." };
  try {
    await saveMalay(t.kind, t.id, { title, lead, sections, alt });
  } catch (error) {
    console.error("i18n: could not save Malay", error);
    return { error: "Could not save. Try again." };
  }
  refresh(t.kind, t.id);
  return { error: null, note: "Disimpan" };
}
