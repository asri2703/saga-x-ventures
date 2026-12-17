import { after } from "next/server";
import { AI_NOTE, RISK_DISCLAIMER } from "./disclaimer";
import { bearerKey } from "./keys";
import { brandForKey, countCall, touchKey } from "./store";
import { ACCESS_MESSAGE, brandAccess, isLang, type Brand, type Feature, type Lang } from "./types";

/**
 * Every /api/v1 answer goes through here: the key is checked, the brand's
 * access (on, not expired, plan has the feed and the language), the
 * per-minute rate limit, then the call is counted and the handler runs.
 * Every answer carries the risk disclaimer in the brand's language.
 *
 * The API is for servers. Keys must never be put in a browser or an app
 * bundle, so no CORS headers are sent.
 */

export type ApiContext = { brand: Brand; lang: Lang; url: URL };

function fail(status: number, error: string, extra: Record<string, string> = {}): Response {
  return Response.json({ error }, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

export async function serveApi(
  request: Request,
  langParam: string,
  feature: Feature | null,
  endpoint: string,
  handler: (ctx: ApiContext) => Promise<Record<string, unknown> | Response>,
  cacheSeconds = 60,
): Promise<Response> {
  if (!isLang(langParam)) return fail(404, "Unknown language. Use /api/v1/en/... or /api/v1/ms/...");
  const lang = langParam;
  const key = bearerKey(request.headers.get("authorization"));
  if (!key) return fail(401, "Send your API key as: Authorization: Bearer sgx_...");

  let found: Awaited<ReturnType<typeof brandForKey>>;
  try {
    found = await brandForKey(key);
  } catch (error) {
    console.error("api v1: key lookup failed", error);
    return fail(503, "The API is busy. Try again shortly.");
  }
  if (!found) return fail(401, "That API key is not valid or has been revoked.");
  const { brand, keyId, lastUsedAt } = found;

  const access = brandAccess(brand, feature, lang, new Date());
  if (access !== "ok") return fail(ACCESS_MESSAGE[access].status, ACCESS_MESSAGE[access].error);

  let thisMinute = 0;
  try {
    thisMinute = await countCall(brand.id, `${lang}/${endpoint}`);
  } catch (error) {
    // Counting must not take the API down; the call goes through uncounted.
    console.error("api v1: could not count a call", error);
  }
  if (thisMinute > brand.rate_per_minute) {
    return fail(429, `Rate limit: ${brand.rate_per_minute} calls a minute. Cache our answers on your server.`, {
      "Retry-After": "60",
    });
  }
  // At most one write every five minutes to record that the key is in use.
  if (!lastUsedAt || Date.now() - Date.parse(lastUsedAt) > 5 * 60_000) {
    after(() => touchKey(keyId).catch(() => undefined));
  }

  try {
    const out = await handler({ brand, lang, url: new URL(request.url) });
    if (out instanceof Response) return out;
    return Response.json(
      {
        ...out,
        language: lang,
        disclaimer: RISK_DISCLAIMER[lang],
        // A handler may name a truer note for what it lists (auto-published articles).
        ai_note: typeof out.ai_note === "string" ? out.ai_note : AI_NOTE[lang],
        generated_at: new Date().toISOString(),
      },
      {
        headers: {
          "Cache-Control": `private, max-age=${cacheSeconds}`,
          "X-RateLimit-Limit": String(brand.rate_per_minute),
          "X-RateLimit-Remaining": String(Math.max(0, brand.rate_per_minute - thisMinute)),
        },
      },
    );
  } catch (error) {
    console.error(`api v1: ${endpoint} failed`, error);
    return fail(500, "Could not read that just now. Try again shortly.");
  }
}

export function intParam(url: URL, name: string, fallback: number, min: number, max: number): number {
  const n = Number.parseInt(url.searchParams.get(name) ?? "", 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/**
 * The sync cursor: `?since=` an ISO time the brand got from our last answer.
 * Anything unreadable is treated as no cursor at all — a brand that sends
 * nonsense gets the plain newest-first list rather than silence.
 */
export function sinceParam(url: URL): Date | null {
  const raw = url.searchParams.get("since");
  if (!raw) return null;
  const at = new Date(raw);
  return Number.isNaN(at.getTime()) ? null : at;
}

export const notFound = (what: string) => fail(404, `${what} not found.`);
