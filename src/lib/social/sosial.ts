/**
 * Posting to social accounts through SosialAPI (api.sosial.app), pay as you go.
 *
 * Asri asked for this on 22 Dec 2026: connect Instagram, TikTok, Threads and
 * the rest once, from HQ, and post or schedule from here. Sosial holds the
 * OAuth connections; HQ only holds its API key, on the server.
 *
 * Settings (Vercel, saga-x-ventures, as Secrets):
 *   SOSIAL_API_KEY    the PAYG key from api.sosial.app/console (sos_payg_…).
 *                     Without it nothing is called.
 *   SOSIAL_POST_KEY   optional, 32+ characters: lets a server (not a browser)
 *                     call /api/hq/sosial with `Authorization: Bearer <key>`.
 *   SOSIAL_OFF=1      stops every call, whatever else is set.
 *
 * Money: Sosial charges the wallet per post (about US$0.01 in beta) and a
 * fraction of a cent per call; failed calls are free. Every write sends an
 * Idempotency-Key, so a retry of the same request is never charged or posted
 * twice. Nothing here retries on its own: a reset connection can arrive after
 * Sosial has already published, and the caller should look first.
 *
 * Shapes: Sosial's docs (22 Dec 2026) give request fields but few response
 * examples. The readers below accept the likely spellings (`id` or `_id`, a
 * bare array or one under `data`, …) and the admin page shows what came back,
 * so a wrong guess shows up as an empty list with the raw answer beside it,
 * not as a crash.
 */

const API = "https://api.sosial.app/v2";

/** The networks Sosial posts to, as Sosial spells them. */
export const PLATFORMS = [
  "instagram",
  "facebook",
  "threads",
  "tiktok",
  "twitter",
  "youtube",
  "linkedin",
  "pinterest",
  "telegram",
] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_NAMES: Record<Platform, string> = {
  instagram: "Instagram",
  facebook: "Facebook",
  threads: "Threads",
  tiktok: "TikTok",
  twitter: "X",
  youtube: "YouTube",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  telegram: "Telegram",
};

export const isPlatform = (v: unknown): v is Platform =>
  typeof v === "string" && (PLATFORMS as readonly string[]).includes(v);

/** Sosial schedules up to 90 days ahead. */
export const MAX_SCHEDULE_DAYS = 90;

/** TikTok's choices for who sees a post. It has no default. */
export const TIKTOK_PRIVACY = [
  "PUBLIC_TO_EVERYONE",
  "MUTUAL_FOLLOW_FRIENDS",
  "FOLLOWER_OF_CREATOR",
  "SELF_ONLY",
] as const;

export type SosialConfig = { key: string };

function isOff(value: string | undefined): boolean {
  const v = (value ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false" && v !== "no";
}

/** The settings, or why Sosial is off. Pure, so every way of saying no is tested. */
export function sosialConfig(env: Record<string, string | undefined>): SosialConfig | { off: string } {
  if (isOff(env.SOSIAL_OFF)) return { off: "SOSIAL_OFF is set." };
  const key = env.SOSIAL_API_KEY?.trim() ?? "";
  if (!key) return { off: "SOSIAL_API_KEY is not set." };
  // Said without echoing any of it: the key is a secret even when wrong.
  if (!/^sos_[A-Za-z0-9_-]{8,}$/.test(key)) return { off: "SOSIAL_API_KEY does not look like a Sosial key (sos_payg_…)." };
  return { key };
}

/** The server-to-server key, when one is set and long enough to be one. */
export function sosialPostKey(env: Record<string, string | undefined>): string | null {
  const key = env.SOSIAL_POST_KEY?.trim() ?? "";
  return key.length >= 32 ? key : null;
}

/* ------------------------------------------------------------------ *
 * Calling Sosial
 * ------------------------------------------------------------------ */

export type Answer<T = unknown> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; code: string | null; reason: string };

/** Never lets the key, or anything shaped like one, into a message. */
export function redact(text: string): string {
  return text.replace(/sos_[A-Za-z0-9_-]+/g, "sos_…").replace(/Bearer\s+\S+/gi, "Bearer …");
}

const PLAIN: Record<string, string> = {
  invalid_api_key: "Sosial does not accept the API key. Check SOSIAL_API_KEY in Vercel.",
  insufficient_balance: "The Sosial wallet is empty. Top it up in the Sosial console.",
  daily_spend_limit: "The key's daily spend limit is reached.",
  monthly_spend_limit: "The key's monthly spend limit is reached.",
  insufficient_permission: "This key is not allowed to do that.",
  rate_limited: "Too many calls to Sosial just now. Wait a minute.",
  storage_quota_exceeded: "Sosial's media storage for this account is full.",
  media_too_large: "The file is too large for Sosial.",
};

/** Sosial's error body is not documented: take a code and a message from wherever they are. */
export function readError(status: number, body: unknown): { code: string | null; reason: string } {
  const b = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const inner = (b.error && typeof b.error === "object" ? b.error : {}) as Record<string, unknown>;
  const code =
    [inner.code, b.code, typeof b.error === "string" ? b.error : undefined].find(
      (v): v is string => typeof v === "string" && /^[a-z_]{3,60}$/.test(v),
    ) ?? null;
  const message = [inner.message, b.message, b.detail, typeof b.error === "string" ? b.error : undefined].find(
    (v): v is string => typeof v === "string" && v.trim() !== "",
  );
  const reason = (code && PLAIN[code]) || message || `Sosial answered ${status}.`;
  return { code, reason: redact(reason).slice(0, 300) };
}

export async function sosialCall<T = unknown>(
  config: SosialConfig,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  idempotencyKey?: string,
): Promise<Answer<T>> {
  const headers: Record<string, string> = { Authorization: `Bearer ${config.key}`, Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      status: 502,
      code: null,
      reason: redact(`Sosial could not be reached (${why}). A post may still have gone out: look before sending again.`),
    };
  }
  let data: unknown = null;
  const text = await res.text().catch(() => "");
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text.slice(0, 200) };
    }
  }
  if (!res.ok) return { ok: false, status: res.status, ...readError(res.status, data) };
  return { ok: true, status: res.status, data: data as T };
}

/* ------------------------------------------------------------------ *
 * Reading Sosial's answers
 * ------------------------------------------------------------------ */

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec => (v && typeof v === "object" && !Array.isArray(v) ? (v as Rec) : {});
const str = (...vs: unknown[]): string | null =>
  vs.find((v): v is string => typeof v === "string" && v.trim() !== "")?.trim() ?? null;

/** A list, whether it came bare or under data/items/results/(the name). */
export function listOf(body: unknown, name?: string): Rec[] {
  if (Array.isArray(body)) return body.filter((x) => x && typeof x === "object") as Rec[];
  const b = rec(body);
  for (const k of [name, "data", "items", "results"].filter(Boolean) as string[]) {
    if (Array.isArray(b[k])) return listOf(b[k]);
    if (b[k] && typeof b[k] === "object") {
      const inner = listOf(b[k], name);
      if (inner.length) return inner;
    }
  }
  return [];
}

/** A single object, whether bare or under data. */
export function oneOf(body: unknown): Rec {
  const b = rec(body);
  return b.data && typeof b.data === "object" && !Array.isArray(b.data) ? (b.data as Rec) : b;
}

export type Profile = { id: string; name: string; externalId: string | null };
export function readProfiles(body: unknown): Profile[] {
  return listOf(body, "profiles").flatMap((p) => {
    const id = str(p.id, p._id, p.profileId);
    return id ? [{ id, name: str(p.name) ?? id, externalId: str(p.externalId, p.external_id) }] : [];
  });
}

export type Account = {
  id: string;
  platform: string;
  name: string;
  username: string | null;
  status: string | null;
};
export function readAccounts(body: unknown): Account[] {
  return listOf(body, "accounts").flatMap((a) => {
    const id = str(a.id, a._id, a.accountId);
    if (!id) return [];
    const platform = (str(a.platform, a.provider, a.network) ?? "unknown").toLowerCase();
    const username = str(a.username, a.handle, a.screenName);
    return [
      {
        id,
        platform,
        name: str(a.name, a.displayName, a.display_name, username) ?? id,
        username,
        status: str(a.status, a.state),
      },
    ];
  });
}

export type ConnectionOption = { id: string; name: string };
export type Connection = {
  id: string;
  status: string;
  authUrl: string | null;
  options: ConnectionOption[];
  accountIds: string[];
};
export function readConnection(body: unknown): Connection | null {
  const c = oneOf(body);
  const id = str(c.id, c._id, c.connectionId);
  if (!id) return null;
  const rawOptions = ["options", "selectionOptions", "selection", "pages", "choices", "accounts"]
    .map((k) => c[k])
    .find((v) => Array.isArray(v)) as unknown[] | undefined;
  const options = (rawOptions ?? []).flatMap((o) => {
    const r = rec(o);
    const oid = str(r.id, r.optionId, r._id, r.value);
    return oid ? [{ id: oid, name: str(r.name, r.label, r.title, r.username) ?? oid }] : [];
  });
  const accountIds = (Array.isArray(c.accountIds) ? c.accountIds : []).filter(
    (x): x is string => typeof x === "string",
  );
  const authUrl = str(c.authUrl, c.auth_url, c.url);
  return {
    id,
    status: str(c.status) ?? "unknown",
    // Only Sosial's own or a network's https page is ever offered as a link.
    authUrl: authUrl && /^https:\/\//.test(authUrl) ? authUrl : null,
    options,
    accountIds,
  };
}

/** The connection started last on this browser, so the admin page can follow it. */
export const CONNECTION_COOKIE = "hq_sosial_connection";

/** "2027-01-07T21:00" typed in Malaysia time, as an instant. Pure. */
export function malaysiaTime(local: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const d = new Date(`${local}:00+08:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Sosial's ids go into paths: letters, digits, _ and - only. */
export const validId = (v: string) => /^[A-Za-z0-9_-]{1,100}$/.test(v);

/* ------------------------------------------------------------------ *
 * What can be posted
 * ------------------------------------------------------------------ */

export type Target = { platform: Platform; accountId: string };

export type PostInput = {
  content: string;
  targets: Target[];
  /** Public https addresses of pictures or videos. */
  media: { type: "image" | "video"; url: string }[];
  /** "now" publishes, a date schedules, null saves a draft. */
  when: "now" | Date | null;
  tiktok?: {
    privacy: (typeof TIKTOK_PRIVACY)[number];
    allowComment: boolean;
    allowDuet: boolean;
    allowStitch: boolean;
    /** Asri saw the post and agreed to publish it. TikTok asks for both. */
    previewConfirmed: boolean;
    consentGiven: boolean;
  };
  instagramKind?: "feed" | "reel" | "story";
};

const VIDEO = /\.(mp4|mov|m4v|webm)(\?|$)/i;
/** Picture or video, from the address. Sosial needs to be told which. */
export const mediaType = (url: string): "image" | "video" => (VIDEO.test(url) ? "video" : "image");

/** Why Sosial would refuse this post, or null when it is fine to send. Pure. */
export function postProblem(p: PostInput, now: Date): string | null {
  if (p.targets.length === 0) return "Tick at least one account.";
  if (!p.content.trim() && p.media.length === 0) return "Write something or add a picture or video.";
  if (p.targets.some((t) => !validId(t.accountId))) return "An account id is not valid. Reload the page.";
  if (p.media.some((m) => !/^https:\/\/[^\s]+$/.test(m.url))) return "Media must be public https addresses.";
  const platforms = new Set(p.targets.map((t) => t.platform));
  const hasVideo = p.media.some((m) => m.type === "video");
  if (platforms.has("instagram") && p.media.length === 0) return "Instagram needs a picture or video.";
  if (platforms.has("tiktok")) {
    if (p.media.length === 0) return "TikTok needs a video or pictures.";
    if (!p.tiktok) return "Choose who can see the TikTok post.";
    if (p.when === "now" || p.when instanceof Date) {
      if (!p.tiktok.previewConfirmed || !p.tiktok.consentGiven) {
        return "For TikTok, tick that you saw the post and agree to publish it.";
      }
    }
  }
  if (platforms.has("youtube") && !hasVideo) return "YouTube needs a video.";
  if (platforms.has("threads") && [...p.content].length > 500) return "Threads takes 500 characters at most.";
  if (platforms.has("twitter") && [...p.content].length > 280) return "X takes 280 characters at most.";
  if (p.when instanceof Date) {
    const ms = p.when.getTime() - now.getTime();
    if (!Number.isFinite(ms)) return "The schedule time is not valid.";
    if (ms < 60_000) return "Schedule at least a minute from now.";
    if (ms > MAX_SCHEDULE_DAYS * 86_400_000) return `Sosial schedules up to ${MAX_SCHEDULE_DAYS} days ahead.`;
  }
  return null;
}

/** The body for POST /v2/posts and /v2/posts/validate. Pure. */
export function postBody(p: PostInput): Rec {
  const platforms = p.targets.map((t) => {
    const entry: Rec = { platform: t.platform, accountId: t.accountId };
    if (t.platform === "instagram" && p.instagramKind && p.instagramKind !== "feed") {
      entry.platformSpecificData = { contentType: p.instagramKind };
    }
    return entry;
  });
  const body: Rec = { content: p.content.trim(), platforms };
  if (p.media.length) body.mediaItems = p.media.map((m) => ({ type: m.type, url: m.url }));
  if (p.tiktok && p.targets.some((t) => t.platform === "tiktok")) {
    body.tiktokSettings = {
      privacy_level: p.tiktok.privacy,
      allow_comment: p.tiktok.allowComment,
      allow_duet: p.tiktok.allowDuet,
      allow_stitch: p.tiktok.allowStitch,
      content_preview_confirmed: p.tiktok.previewConfirmed,
      express_consent_given: p.tiktok.consentGiven,
    };
  }
  if (p.when === "now") body.publishNow = true;
  else if (p.when instanceof Date) body.scheduledFor = p.when.toISOString();
  return body;
}

/**
 * One key per post as Asri meant it: the same form sent twice (a double
 * click, a retry after a timeout) carries the same key, so Sosial posts and
 * charges once. The form makes a fresh nonce each time it is loaded.
 */
export function postIdempotencyKey(nonce: string): string {
  const clean = nonce.replace(/[^A-Za-z0-9-]/g, "").slice(0, 64);
  return `hq-post-${clean || "none"}`;
}

export type PostResult = { id: string | null; status: string | null; warnings: string[] };
export function readPostResult(body: unknown): PostResult {
  const b = oneOf(body);
  const post = rec(b.post && typeof b.post === "object" ? b.post : b);
  const warnings = (Array.isArray(b.warnings) ? b.warnings : []).map((w) =>
    typeof w === "string" ? w : str(rec(w).message, rec(w).code) ?? "warning",
  );
  return { id: str(post.id, post._id, post.postId), status: str(post.status), warnings };
}

export type Validation = { valid: boolean; problems: string[]; warnings: string[]; costMicros: number | null };
export function readValidation(body: unknown): Validation {
  const b = oneOf(body);
  const words = (v: unknown) =>
    (Array.isArray(v) ? v : []).map((w) => (typeof w === "string" ? w : str(rec(w).message, rec(w).code) ?? "problem"));
  const problems = words(b.problems);
  const cost = Number(b.estimatedCostMicros);
  return {
    valid: b.valid === true || (b.valid === undefined && problems.length === 0),
    problems,
    warnings: words(b.warnings),
    costMicros: Number.isFinite(cost) ? cost : null,
  };
}

/** Micros of a US dollar, as money. Sosial's unit is assumed to be micro-USD. */
export const usd = (micros: number) => `US$${(micros / 1_000_000).toFixed(micros < 10_000 ? 4 : 2)}`;

/** A post from the JSON an automation sends to /api/hq/sosial. Pure. */
export function postFromJson(raw: Rec): PostInput | string {
  const content = typeof raw.content === "string" ? raw.content : "";
  const targets = (Array.isArray(raw.targets) ? raw.targets : []).flatMap((t) => {
    const r = rec(t);
    return isPlatform(r.platform) && typeof r.accountId === "string"
      ? [{ platform: r.platform, accountId: r.accountId }]
      : [];
  });
  if (targets.length === 0) return 'Send "targets": [{ "platform": "threads", "accountId": "…" }].';
  const media = (Array.isArray(raw.media) ? raw.media : []).flatMap((m) =>
    typeof m === "string" ? [{ type: mediaType(m), url: m }] : [],
  );
  let when: PostInput["when"] = null;
  if (raw.publishNow === true) when = "now";
  else if (typeof raw.scheduledFor === "string") {
    const d = new Date(raw.scheduledFor);
    if (Number.isNaN(d.getTime())) return "scheduledFor is not a date.";
    when = d;
  }
  const t = rec(raw.tiktok);
  const privacy = (TIKTOK_PRIVACY as readonly string[]).includes(t.privacy as string)
    ? (t.privacy as (typeof TIKTOK_PRIVACY)[number])
    : null;
  return {
    content,
    targets,
    media,
    when,
    ...(privacy
      ? {
          tiktok: {
            privacy,
            allowComment: t.allowComment !== false,
            allowDuet: t.allowDuet === true,
            allowStitch: t.allowStitch === true,
            previewConfirmed: t.previewConfirmed === true,
            consentGiven: t.consentGiven === true,
          },
        }
      : {}),
  };
}
