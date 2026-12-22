"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import {
  CONNECTION_COOKIE,
  TIKTOK_PRIVACY,
  malaysiaTime,
  isPlatform,
  mediaType,
  postBody,
  postIdempotencyKey,
  postProblem,
  readConnection,
  readPostResult,
  readValidation,
  sosialCall,
  sosialConfig,
  usd,
  validId,
  type PostInput,
  type Target,
} from "@/lib/social/sosial";

/**
 * Sosial actions for the admin desk. Each checks the admin session itself,
 * and each write to Sosial is one call with an Idempotency-Key: nothing here
 * retries, because a retry can post twice.
 */

export type SocialState = { error: string | null; note?: string | null; lines?: string[] };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};

function config() {
  const c = sosialConfig(process.env);
  if ("off" in c) throw new Error(c.off);
  return c;
}

/** Where Sosial sends Asri back after he approves on the network's own page. */
async function backTo(profileId: string): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}${await hqBase()}/admin/social?profile=${encodeURIComponent(profileId)}`;
}

export async function createProfileAction(_prev: SocialState, form: FormData): Promise<SocialState> {
  await requireAdmin();
  const name = text(form, "name").slice(0, 80);
  if (!name) return { error: "Give the profile a name, for example Mastery Signal." };
  const externalId = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "hq";
  let c;
  try {
    c = config();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const made = await sosialCall(c, "POST", "/profiles", { name, externalId }, `hq-profile-${externalId}`);
  if (!made.ok) {
    return { error: made.status === 409 ? "A profile with this name already exists in Sosial." : made.reason };
  }
  revalidatePath("/apps/admin/social");
  return { error: null, note: `Profile ${name} is ready. Connect its accounts below.` };
}

/** Starts Sosial's hosted connect and sends Asri to approve it himself. */
export async function connectAction(_prev: SocialState, form: FormData): Promise<SocialState> {
  await requireAdmin();
  const profileId = text(form, "profile_id");
  const platform = text(form, "platform");
  if (!validId(profileId) || !isPlatform(platform)) return { error: "Something is missing. Reload the page." };
  let c;
  try {
    c = config();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const started = await sosialCall(
    c,
    "POST",
    "/connections",
    { platform, profileId, redirectUrl: await backTo(profileId) },
    `hq-connect-${profileId}-${platform}-${crypto.randomUUID()}`,
  );
  if (!started.ok) return { error: started.reason };
  const connection = readConnection(started.data);
  if (!connection) return { error: "Sosial did not say which connection it started. Try again." };

  (await cookies()).set(CONNECTION_COOKIE, connection.id, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60,
  });

  if (platform === "telegram") {
    // Sosial's bot: a one-time code that Asri sends to it from the group.
    const t = (started.data && typeof started.data === "object" ? (started.data as Record<string, unknown>).telegram : null) as
      | Record<string, unknown>
      | null;
    const lines = [t?.instructions, t?.code ? `Code: ${t.code}` : null, t?.botUsername ? `Bot: @${t.botUsername}` : null]
      .filter((x): x is string => typeof x === "string" && x !== "");
    revalidatePath("/apps/admin/social");
    return { error: null, note: "Telegram is waiting for the code. It works once, for 30 minutes.", lines };
  }
  if (connection.status === "connected") {
    revalidatePath("/apps/admin/social");
    return { error: null, note: "Connected." };
  }
  if (!connection.authUrl) return { error: "Sosial gave no page to approve the connection on. Try again." };
  redirect(connection.authUrl);
}

/** For a network that asks which page or account to connect. */
export async function completeConnectionAction(_prev: SocialState, form: FormData): Promise<SocialState> {
  await requireAdmin();
  const id = text(form, "connection_id");
  const optionIds = form.getAll("option").filter((v): v is string => typeof v === "string" && validId(v));
  if (!validId(id)) return { error: "Something is missing. Reload the page." };
  if (optionIds.length === 0) return { error: "Tick at least one." };
  let c;
  try {
    c = config();
  } catch (e) {
    return { error: (e as Error).message };
  }
  const done = await sosialCall(c, "POST", `/connections/${id}/complete`, { optionIds }, `hq-complete-${id}`);
  if (!done.ok) return { error: done.status === 409 ? "This connection is already completed." : done.reason };
  (await cookies()).delete(CONNECTION_COOKIE);
  revalidatePath("/apps/admin/social");
  return { error: null, note: "Connected." };
}

export async function forgetConnectionAction(): Promise<void> {
  await requireAdmin();
  (await cookies()).delete(CONNECTION_COOKIE);
  revalidatePath("/apps/admin/social");
}

function readPostForm(form: FormData, intent: string): PostInput | string {
  const targets: Target[] = form.getAll("target").flatMap((v) => {
    if (typeof v !== "string") return [];
    const [platform, accountId] = v.split(":", 2);
    return isPlatform(platform) && accountId && validId(accountId) ? [{ platform, accountId }] : [];
  });
  const media = text(form, "media")
    .split(/\s+/)
    .filter(Boolean)
    .map((url) => ({ type: mediaType(url), url }));
  let when: PostInput["when"] = null;
  if (intent === "now") when = "now";
  if (intent === "schedule") {
    const at = malaysiaTime(text(form, "scheduled_for"));
    if (!at) return "Pick the date and time to post (Malaysia time).";
    when = at;
  }
  const privacy = text(form, "tiktok_privacy");
  const kind = text(form, "instagram_kind");
  return {
    content: text(form, "content"),
    targets,
    media,
    when,
    ...((TIKTOK_PRIVACY as readonly string[]).includes(privacy)
      ? {
          tiktok: {
            privacy: privacy as (typeof TIKTOK_PRIVACY)[number],
            allowComment: form.get("tiktok_comment") === "on",
            allowDuet: form.get("tiktok_duet") === "on",
            allowStitch: form.get("tiktok_stitch") === "on",
            previewConfirmed: form.get("tiktok_preview") === "on",
            consentGiven: form.get("tiktok_consent") === "on",
          },
        }
      : {}),
    ...(kind === "reel" || kind === "story" ? { instagramKind: kind } : {}),
  };
}

/**
 * One form, four buttons: Check (free, posts nothing), Save draft, Schedule,
 * Publish now. The form's nonce makes a double click one post, not two.
 */
export async function postAction(_prev: SocialState, form: FormData): Promise<SocialState> {
  await requireAdmin();
  const intent = text(form, "intent");
  if (!["check", "draft", "schedule", "now"].includes(intent)) return { error: "Something is missing. Reload the page." };
  const post = readPostForm(form, intent);
  if (typeof post === "string") return { error: post };
  const why = postProblem(post, new Date());
  if (why) return { error: why };
  let c;
  try {
    c = config();
  } catch (e) {
    return { error: (e as Error).message };
  }

  if (intent === "check") {
    const checked = await sosialCall(c, "POST", "/posts/validate", postBody({ ...post, when: null }));
    if (!checked.ok) return { error: checked.reason };
    const v = readValidation(checked.data);
    const cost = v.costMicros === null ? null : `Estimated cost: ${usd(v.costMicros)}.`;
    return v.valid
      ? { error: null, note: ["Sosial accepts this post.", cost].filter(Boolean).join(" "), lines: v.warnings }
      : { error: "Sosial would refuse this post.", lines: [...v.problems, ...v.warnings] };
  }

  const nonce = text(form, "nonce");
  if (!validId(nonce)) return { error: "Something is missing. Reload the page." };
  const sent = await sosialCall(c, "POST", "/posts", postBody(post), postIdempotencyKey(`${nonce}-${intent}`));
  if (!sent.ok) {
    console.error(`admin sosial: ${intent} not done — ${sent.reason}`);
    return { error: sent.reason };
  }
  const r = readPostResult(sent.data);
  revalidatePath("/apps/admin/social");
  const done =
    intent === "now"
      ? "Sent to publish."
      : intent === "schedule"
        ? `Scheduled for ${(post.when as Date).toLocaleString("en-GB", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "medium", timeStyle: "short" })} Malaysia time.`
        : "Saved as a draft in Sosial.";
  return { error: null, note: [done, r.status ? `Status: ${r.status}.` : null].filter(Boolean).join(" "), lines: r.warnings };
}
