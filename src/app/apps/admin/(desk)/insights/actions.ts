"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import { namesUs } from "@/lib/white-label";
import { makeMalay, markMalayStale } from "@/lib/i18n/content";
import { compileContext } from "@/lib/insights/compile";
import { createDraft, deleteInsight, readInsight, setCall, setStatus, updateInsight } from "@/lib/insights/store";
import { forget, setSendings, split, withdrawEverywhere } from "@/lib/brands/publications";
import { DIRECTIONS, topicBySlug, type Direction } from "@/lib/insights/topics";
import { HEADINGS, INSIGHT_MODEL, writeInsight, writePrediction } from "@/lib/insights/write";

/**
 * Insight actions. Each one checks the admin session itself: the forms only
 * show when signed in, but a request can be sent without the form.
 */

export type ActionState = { error: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

export async function generateAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const topic = topicBySlug(text(form, "topic"));
  const direction = text(form, "direction") as Direction;
  // Written in English; the Malay version follows straight after.
  const language = "en" as const;
  const notes = text(form, "notes").trim().slice(0, 1000) || null;
  if (!topic) return { error: "Pick a topic." };
  if (!DIRECTIONS.includes(direction)) return { error: "Pick your call: up, down or sideways." };

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { error: "ANTHROPIC_API_KEY is not set here, so the writer cannot run. Add it to .env.local." };

  let id: string;
  try {
    const context = await compileContext(topic, { direction, notes });
    const article = await writeInsight(context, language, apiKey);
    if (!article) return { error: "The writer's answer was not usable. Try again." };
    id = await createDraft({
      topic: topic.slug,
      direction,
      language,
      notes,
      title: article.title,
      body: article.body,
      context,
      model: INSIGHT_MODEL,
    });
  } catch (error) {
    console.error("insights: could not write", error);
    return { error: "Could not write the insight just now. Try again in a minute." };
  }
  // A failed translation leaves the English draft as it is; Asri can retry.
  await makeMalay("insight", id).catch((e) => console.error("insights: Malay version failed", e));
  revalidatePath("/apps/admin/insights");
  redirect(`${await hqBase()}/admin/insights/${id}`);
}

/**
 * The call on a draft the sweep prepared.
 *
 * The article is already written and is not touched: a direction does not
 * change what the data said. Only the prediction section is written, and
 * it is appended, so the page's box has something to show.
 */
export async function callAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = text(form, "id");
  const direction = text(form, "direction") as Direction;
  const notes = text(form, "notes").trim().slice(0, 1000) || null;
  if (!DIRECTIONS.includes(direction)) return { error: "Pick your call: up, down or sideways." };

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return { error: "ANTHROPIC_API_KEY is not set here, so the writer cannot run." };

  try {
    const item = await readInsight(id);
    if (!item) return { error: "That insight is no longer there." };
    if (item.direction) return { error: "This one already has your call." };

    const paragraph = await writePrediction(item.body, item.language, direction, notes, apiKey);
    if (!paragraph) return { error: "The writer's answer was not usable. Try again." };

    const heading = HEADINGS[item.language][6];
    const body = { ...item.body, sections: [...item.body.sections, { heading, text: paragraph }] };
    // Conditional on the call still being open, so two taps cannot write
    // two different directions onto the same article.
    if (!(await setCall(id, direction, notes, body))) return { error: "The call was already given on this one." };
    // The Malay version was made without the prediction; make it again now
    // the article is complete. A failure leaves the English as it is.
    await makeMalay("insight", id).catch((e) => console.error("insights: Malay version failed", e));
  } catch (error) {
    console.error("insights: could not record the call", error);
    return { error: "Could not save your call just now. Try again in a minute." };
  }

  revalidatePath("/apps/admin/insights");
  revalidatePath(`/apps/admin/insights/${id}`);
  return { error: null };
}

export async function saveAction(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireAdmin();
  const id = text(form, "id");
  const title = text(form, "title").trim().slice(0, 140);
  const summary = text(form, "summary").trim().slice(0, 600);
  const caption = text(form, "social_caption").trim().slice(0, 500);
  const sections: { heading: string; text: string }[] = [];
  for (let i = 0; i < 12; i += 1) {
    const heading = text(form, `heading_${i}`).trim().slice(0, 80);
    const body = text(form, `text_${i}`).trim().slice(0, 2000);
    if (heading && body) sections.push({ heading, text: body });
  }
  if (!title || !summary || sections.length === 0) return { error: "Title, summary and at least one section are needed." };
  // Posted verbatim by every brand that was sent this, as its own words.
  if (caption && namesUs(caption)) return { error: "The caption names us or one of our brands. A brand posts it as its own, so it must name nobody." };
  try {
    await updateInsight(id, { title, body: { summary, sections }, social_caption: caption || null });
    await markMalayStale("insight", id);
  } catch (error) {
    console.error("insights: could not save", error);
    return { error: "Could not save. Try again." };
  }
  revalidatePath("/apps/admin/insights");
  revalidatePath(`/apps/admin/insights/${id}`);
  return { error: null };
}

/**
 * Publishes an insight and sends it to the ticked brands, or takes it back
 * from everywhere. Unpublishing withdraws it from every brand: a piece that
 * is no longer published must not stay on a client's site.
 */
export async function publishAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  const publishing = text(form, "status") === "published";
  await setStatus(id, publishing ? "published" : "draft");
  if (publishing) {
    const { send, withdraw } = split(form.getAll("offered").map(String), form.getAll("brands").map(String));
    await setSendings("insight", id, send, withdraw);
  } else {
    await withdrawEverywhere("insight", id);
  }
  revalidatePath("/apps/admin/insights");
  revalidatePath(`/apps/admin/insights/${id}`);
}

export async function deleteAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  // The piece is going; its record of where it went goes with it.
  await forget("insight", id);
  await deleteInsight(id);
  revalidatePath("/apps/admin/insights");
  redirect(`${await hqBase()}/admin/insights`);
}
