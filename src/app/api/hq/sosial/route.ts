import { isAdmin } from "@/lib/hq-admin";
import { authorised } from "@/lib/record-feed";
import {
  postBody,
  postFromJson,
  postIdempotencyKey,
  postProblem,
  readAccounts,
  readPostResult,
  readProfiles,
  sosialCall,
  sosialConfig,
  sosialPostKey,
  validId,
} from "@/lib/social/sosial";

/**
 * HQ's way for a script or another server to post through SosialAPI.
 *
 *   GET  /api/hq/sosial                  is the key set (never its value), and
 *                                        the profiles and connected accounts
 *   POST /api/hq/sosial                  creates a draft, schedules, or publishes
 *
 * Who may call it: the HQ admin (the signed-in session cookie), or a server
 * holding SOSIAL_POST_KEY as `Authorization: Bearer <key>`. Anyone else gets
 * 401: every post spends Sosial credit and speaks in Asri's name.
 *
 * POST, as JSON:
 *   {
 *     "content": "…",
 *     "targets": [{ "platform": "threads", "accountId": "…" }],
 *     "media": ["https://…/video.mp4"],          optional
 *     "publishNow": true | "scheduledFor": "2027-01-07T13:00:00Z" | neither (draft),
 *     "tiktok": { "privacy": "PUBLIC_TO_EVERYONE" },   needed for TikTok
 *     "idempotencyKey": "…"                     optional; same key, one post
 *   }
 *
 * TikTok asks the person to confirm they saw the post and agree to publish it.
 * A server cannot say that for Asri, so through the key TikTok only takes
 * drafts; he publishes those from HQ or Sosial himself.
 *
 * Answers { ok: true, id, status, warnings } or { error }. Nothing retries.
 */

export const dynamic = "force-dynamic";

async function caller(request: Request): Promise<"admin" | "server" | null> {
  const key = sosialPostKey(process.env);
  const header = request.headers.get("authorization");
  if (key && header && authorised(header, key)) return "server";
  return (await isAdmin()) ? "admin" : null;
}

export async function GET(request: Request): Promise<Response> {
  if (!(await caller(request))) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const config = sosialConfig(process.env);
  if ("off" in config) return Response.json({ configured: false, reason: config.off });

  const profiles = await sosialCall(config, "GET", "/profiles");
  if (!profiles.ok) return Response.json({ configured: true, error: profiles.reason }, { status: 502 });
  const list = readProfiles(profiles.data);
  const accounts = await Promise.all(
    list.map(async (p) => {
      const a = await sosialCall(config, "GET", `/accounts?profileId=${encodeURIComponent(p.id)}`);
      return { profile: p, accounts: a.ok ? readAccounts(a.data) : [], error: a.ok ? null : a.reason };
    }),
  );
  return Response.json({ configured: true, profiles: accounts });
}

export async function POST(request: Request): Promise<Response> {
  const who = await caller(request);
  if (!who) return Response.json({ error: "Unauthorised" }, { status: 401 });
  const config = sosialConfig(process.env);
  if ("off" in config) return Response.json({ error: config.off }, { status: 503 });

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return Response.json({ error: "Send JSON." }, { status: 400 });
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return Response.json({ error: "Send a JSON object." }, { status: 400 });
  }
  const json = raw as Record<string, unknown>;
  const post = postFromJson(json);
  if (typeof post === "string") return Response.json({ error: post }, { status: 400 });
  if (post.tiktok && who === "server") {
    post.tiktok = { ...post.tiktok, previewConfirmed: false, consentGiven: false };
  }
  const why = postProblem(post, new Date());
  if (why) return Response.json({ error: why }, { status: 400 });

  const nonce =
    typeof json.idempotencyKey === "string" && validId(json.idempotencyKey) ? json.idempotencyKey : crypto.randomUUID();
  const sent = await sosialCall(config, "POST", "/posts", postBody(post), postIdempotencyKey(nonce));
  if (!sent.ok) {
    console.error(`hq sosial: post not created — ${sent.reason}`);
    return Response.json({ error: sent.reason, code: sent.code }, { status: sent.status >= 500 ? 502 : sent.status });
  }
  return Response.json({ ok: true, ...readPostResult(sent.data) });
}
