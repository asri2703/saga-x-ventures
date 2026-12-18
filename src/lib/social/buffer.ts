import { serviceClient } from "@/lib/supabase";

/**
 * Posts an article to social through Buffer the moment it is published.
 *
 * Asri asked for every article to go out to social instantly (18 Dec 2026).
 * Until now that was Mastery's job, done on its next content sync, and since
 * 14 Dec it had not reached Buffer once, with the reason hidden in a cron
 * answer nobody reads. HQ posts it itself now, so it happens at the moment
 * of publishing and every result is recorded here (social_posts), where the
 * desk shows it.
 *
 * Settings (Vercel, saga-x-ventures):
 *   BUFFER_ACCESS_TOKEN   Buffer API token, as a Secret. Without it nothing posts.
 *   BUFFER_CHANNEL_IDS    comma-separated Buffer channel ids to post to.
 *   SOCIAL_POST_LINK      the link at the end of each post (a brand's site).
 *   SOCIAL_POST_OFF=1     stops all posting, whatever else is set.
 *
 * Buffer takes a picture only as its own asset, so the article's picture is
 * uploaded to Buffer from its public address first and attached by the id
 * Buffer returns (developers.buffer.com, hosting media). The token needs
 * Buffer's assets permission for that; without it, Threads still posts the
 * text and Instagram is skipped with the reason.
 *
 * One post per article per channel, ever: the row in social_posts is claimed
 * before Buffer is called, so a second publish, a retry or two runs racing
 * cannot post twice. A table that cannot be written means nothing is posted.
 */

const BUFFER_API = "https://api.buffer.com";

export const RISK_LINE = "Not financial advice. Trading is risky.";

export type SocialConfig = { token: string; channelIds: string[]; link: string | null };

/** The settings, or why posting is off. Pure, so every way of saying no is tested. */
export function socialConfig(env: Record<string, string | undefined>): SocialConfig | { off: string } {
  const off = (env.SOCIAL_POST_OFF ?? "").trim().toLowerCase();
  if (off && off !== "0" && off !== "false" && off !== "no") return { off: "SOCIAL_POST_OFF is set." };
  const token = env.BUFFER_ACCESS_TOKEN?.trim() ?? "";
  if (!token) return { off: "BUFFER_ACCESS_TOKEN is not set." };
  const channelIds = (env.BUFFER_CHANNEL_IDS ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter((s) => /^[a-f0-9]{24}$/i.test(s));
  if (channelIds.length === 0) return { off: "BUFFER_CHANNEL_IDS is not set." };
  const link = env.SOCIAL_POST_LINK?.trim() || null;
  return { token, channelIds, link: link && /^https:\/\//.test(link) ? link : null };
}

function firstSentence(text: string): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  // A stop followed by a capital ends a sentence, so "U.S. data" stays whole.
  return t.split(/(?<=[.!?])\s+(?=["'A-Z])/)[0] ?? "";
}

/**
 * The post text: the caption Asri wrote when there is one, otherwise the title
 * and the summary's first sentence; then the risk line and the link. Kept
 * under 500 characters, Threads' limit.
 */
export function postText(a: { title: string; dek: string; socialCaption: string | null }, link: string | null): string {
  const tail = [RISK_LINE, link].filter(Boolean).join("\n\n");
  const written = a.socialCaption?.trim();
  const head = written || [a.title.trim(), firstSentence(a.dek)].filter(Boolean).join("\n\n");
  const room = 500 - tail.length - 2;
  const body = [...head].length <= room ? head : `${[...head].slice(0, room - 1).join("").trimEnd()}…`;
  return `${body}\n\n${tail}`;
}

export type Channel = { id: string; name: string; service: string; isDisconnected: boolean; isLocked: boolean };

/** Why a channel cannot take this post, or null when it can. Pure. */
export function skipReason(channel: Channel | undefined, hasImage: boolean): string | null {
  if (!channel) return "channel not found on this Buffer account";
  if (channel.isDisconnected) return "lost its connection in Buffer; reconnect it there";
  if (channel.isLocked) return "locked in Buffer (plan limit)";
  if (channel.service === "tiktok") return "TikTok takes video only";
  if (channel.service === "instagram" && !hasImage) return "Instagram needs a picture";
  return null;
}

type Gql<T> = { ok: true; data: T } | { ok: false; reason: string };

async function gql<T>(token: string, query: string, variables: Record<string, unknown> = {}): Promise<Gql<T>> {
  try {
    const res = await fetch(BUFFER_API, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(20_000),
    });
    const json = (await res.json().catch(() => null)) as { data?: T; errors?: { message?: string }[] } | null;
    if (!res.ok) return { ok: false, reason: `Buffer answered HTTP ${res.status}` };
    if (json?.errors?.length) return { ok: false, reason: String(json.errors[0]?.message ?? "Buffer returned an error") };
    if (!json?.data) return { ok: false, reason: "Buffer sent an empty answer" };
    return { ok: true, data: json.data };
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, reason: timeout ? "Buffer did not answer in time" : "Could not reach Buffer" };
  }
}

async function channels(token: string): Promise<Gql<{ org: string; list: Channel[] }>> {
  const orgs = await gql<{ account?: { organizations?: { id: string }[] } }>(token, "query { account { organizations { id } } }");
  if (!orgs.ok) return orgs;
  const org = orgs.data.account?.organizations?.[0]?.id;
  if (!org) return { ok: false, reason: "No organization on this Buffer account" };
  const ch = await gql<{ channels?: Channel[] }>(
    token,
    `query { channels(input:{ organizationId:${gqlValue(org)} }){ id name service isDisconnected isLocked } }`,
  );
  return ch.ok ? { ok: true, data: { org, list: ch.data.channels ?? [] } } : ch;
}

const UPLOAD_URL = "https://uploads.buffer.com/uploads/url";

/** A file name with the picture's own extension, since Buffer reads the format from it. Pure. */
export function uploadName(imageUrl: string, articleId: string): string {
  let ext = "jpg";
  try {
    const m = new URL(imageUrl).pathname.toLowerCase().match(/\.(png|jpe?g|webp|gif)$/);
    if (m) ext = m[1] === "jpeg" ? "jpg" : m[1];
  } catch {
    // keep jpg
  }
  return `article-${articleId}.${ext}`;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Buffer takes pictures only as its own assets, attached by id, so the
 * article's picture is uploaded from its public address first. Returns the
 * asset id once Buffer has it stored, or why not.
 */
async function uploadPicture(token: string, org: string, imageUrl: string, articleId: string): Promise<Gql<string>> {
  try {
    const res = await fetch(UPLOAD_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}`, Prefer: "wait=25" },
      body: JSON.stringify({ url: imageUrl, metadata: { name: uploadName(imageUrl, articleId), organizationId: org } }),
      signal: AbortSignal.timeout(35_000),
    });
    const json = (await res.json().catch(() => null)) as { id?: string; status?: string; error?: string } | null;
    if (res.status !== 200 && res.status !== 202) {
      return { ok: false, reason: `Buffer could not take the picture (HTTP ${res.status}${json?.error ? `: ${json.error}` : ""})` };
    }
    const id = json?.id;
    if (!id) return { ok: false, reason: "Buffer took the picture but gave no id" };
    if (json?.status === "ready") return { ok: true, data: id };
    if (json?.status === "failed") return { ok: false, reason: "Buffer could not read the picture" };
    // Still arriving: check a few times, 5 then 10 seconds apart.
    for (const ms of [5_000, 10_000]) {
      await wait(ms);
      const q = await gql<{ assets?: { edges?: { node?: { id: string; status: string } }[] } }>(
        token,
        `query { assets(input:{ organizationId:${gqlValue(org)}, ids:${gqlValue([id])} }){ edges { node { id status } } } }`,
      );
      const status = q.ok ? q.data.assets?.edges?.[0]?.node?.status : undefined;
      if (status === "ready") return { ok: true, data: id };
      if (status === "failed") return { ok: false, reason: "Buffer could not read the picture" };
    }
    return { ok: false, reason: "Buffer was still fetching the picture" };
  } catch (error) {
    const timeout = error instanceof Error && error.name === "TimeoutError";
    return { ok: false, reason: timeout ? "Buffer did not take the picture in time" : "Could not send the picture to Buffer" };
  }
}

/**
 * A GraphQL literal for a plain value. The inputs are written inline rather
 * than as typed variables, so no input type name has to be guessed. Strings
 * are JSON-quoted, which GraphQL reads the same way. Pure.
 */
export class GqlEnum {
  constructor(readonly name: string) {}
}

export function gqlValue(v: unknown): string {
  if (v === null || v === undefined) return "null";
  if (v instanceof GqlEnum) return /^[A-Za-z_][A-Za-z0-9_]*$/.test(v.name) ? v.name : "null";
  if (typeof v === "string") return JSON.stringify(v);
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return `[${v.map(gqlValue).join(", ")}]`;
  if (typeof v === "object") {
    return `{ ${Object.entries(v as Record<string, unknown>)
      .filter(([, x]) => x !== undefined)
      .map(([k, x]) => `${k}: ${gqlValue(x)}`)
      .join(", ")} }`;
  }
  return "null";
}

/** The createPost mutation for one channel. schedulingType and mode are enums, so they stay bare. Pure. */
export function createPostMutation(input: { channelId: string; text: string; assetId: string | null; metadata: Record<string, unknown> | null }): string {
  const fields = [
    `channelId: ${gqlValue(input.channelId)}`,
    `text: ${gqlValue(input.text)}`,
    "schedulingType: automatic",
    "mode: shareNow",
    ...(input.assetId ? [`assets: ${gqlValue([{ image: { id: input.assetId } }])}`] : []),
    ...(input.metadata ? [`metadata: ${gqlValue(input.metadata)}`] : []),
  ];
  return (
    `mutation { createPost(input: { ${fields.join(", ")} }) {` +
    " __typename ... on PostActionSuccess { post { id status } } ... on MutationError { message } } }"
  );
}

function metadataFor(service: string): Record<string, unknown> | null {
  if (service === "instagram") return { instagram: { type: new GqlEnum("post"), shouldShareToFeed: true } };
  if (service === "facebook") return { facebook: { type: new GqlEnum("post") } };
  return null;
}

export type SocialResult = { channel: string; status: "posted" | "skipped" | "failed"; detail: string };

/** Claims one article on one channel. False when it was already claimed, or the table is not there. */
async function claim(articleId: string, channelId: string): Promise<boolean> {
  const { error } = await serviceClient()
    .from("social_posts")
    .insert({ kind: "article", content_id: articleId, channel_id: channelId, status: "pending" });
  return !error;
}

async function record(articleId: string, channelId: string, r: SocialResult, label: string, postId: string | null): Promise<void> {
  const { error } = await serviceClient()
    .from("social_posts")
    .update({ status: r.status, detail: `${label}: ${r.detail}`.slice(0, 500), buffer_post_id: postId, updated_at: new Date().toISOString() })
    .eq("kind", "article")
    .eq("content_id", articleId)
    .eq("channel_id", channelId);
  if (error) console.error("social: could not record a result", JSON.stringify(error));
}

/**
 * Posts a published article to every configured channel it has not been
 * posted to. Never throws: the article is published either way.
 */
export async function postArticleToSocial(
  a: { id: string; title: string; dek: string; socialCaption: string | null; imageUrl: string | null },
  env: Record<string, string | undefined> = process.env,
): Promise<SocialResult[]> {
  try {
    const config = socialConfig(env);
    if ("off" in config) return [{ channel: "all", status: "skipped", detail: config.off }];
    const found = await channels(config.token);
    if (!found.ok) {
      console.warn(`social: Buffer refused the channel list: ${found.reason}`);
      return [{ channel: "all", status: "failed", detail: found.reason }];
    }
    const byId = new Map(found.data.list.map((c) => [c.id, c]));
    const text = postText(a, config.link);
    const out: SocialResult[] = [];
    // One upload per article, shared by every channel. Without it, a channel
    // that can post text alone still posts; Instagram is skipped with the reason.
    let assetId: string | null = null;
    let pictureProblem: string | null = null;
    const wanted = config.channelIds.some((id) => {
      const c = byId.get(id);
      return c && !skipReason(c, true);
    });
    if (a.imageUrl && wanted) {
      const up = await uploadPicture(config.token, found.data.org, a.imageUrl, a.id);
      if (up.ok) assetId = up.data;
      else {
        pictureProblem = up.reason;
        console.warn(`social: picture for "${a.title}" not uploaded: ${up.reason}`);
      }
    }
    for (const id of config.channelIds) {
      const channel = byId.get(id);
      const label = channel ? `${channel.service} (${channel.name})` : id;
      const skip = skipReason(channel, Boolean(assetId));
      if (skip || !channel) {
        const why = skip && pictureProblem && channel?.service === "instagram" ? `${skip} (${pictureProblem})` : skip;
        out.push({ channel: label, status: "skipped", detail: why ?? "channel not found" });
        continue;
      }
      if (!(await claim(a.id, id))) {
        out.push({ channel: label, status: "skipped", detail: "already posted, or the social_posts table is missing" });
        continue;
      }
      const res = await gql<{ createPost?: { __typename?: string; message?: string; post?: { id?: string; status?: string } } }>(
        config.token,
        createPostMutation({ channelId: id, text, assetId, metadata: metadataFor(channel.service) }),
      );
      let r: SocialResult;
      let postId: string | null = null;
      if (!res.ok) r = { channel: label, status: "failed", detail: res.reason };
      else {
        const p = res.data.createPost;
        if (!p || p.__typename === "MutationError" || p.message) r = { channel: label, status: "failed", detail: p?.message ?? "Buffer refused the post" };
        else if (p.post?.status === "error") r = { channel: label, status: "failed", detail: "Buffer took the post but could not share it" };
        else {
          postId = p.post?.id ?? null;
          r = { channel: label, status: "posted", detail: p.post?.status ?? "sent" };
        }
      }
      await record(a.id, id, r, label, postId);
      if (r.status === "failed") console.warn(`social: "${a.title}" did not post to ${label}: ${r.detail}`);
      out.push(r);
    }
    return out;
  } catch (error) {
    console.error("social: posting failed", error instanceof Error ? error.message : JSON.stringify(error));
    return [{ channel: "all", status: "failed", detail: "Posting failed part way" }];
  }
}

/** Channels this article already has a row for (posted, failed or under way). Empty when unreadable. */
export async function postedChannels(articleId: string): Promise<Set<string>> {
  try {
    const { data, error } = await serviceClient()
      .from("social_posts")
      .select("channel_id")
      .eq("kind", "article")
      .eq("content_id", articleId);
    if (error) return new Set();
    return new Set((data ?? []).map((r) => String((r as { channel_id: string }).channel_id)));
  } catch {
    return new Set();
  }
}

export type SocialRow = { content_id: string; channel_id: string; status: string; detail: string | null; updated_at: string };

/** The latest results, for the desk. Empty when the table is not there yet. */
export async function recentSocialPosts(limit = 6): Promise<SocialRow[]> {
  try {
    const { data, error } = await serviceClient()
      .from("social_posts")
      .select("content_id, channel_id, status, detail, updated_at")
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (error) return [];
    return (data ?? []) as SocialRow[];
  } catch {
    return [];
  }
}
