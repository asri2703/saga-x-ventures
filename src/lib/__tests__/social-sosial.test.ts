import { beforeEach, expect, test, vi } from "vitest";
import {
  malaysiaTime,
  mediaType,
  postBody,
  postFromJson,
  postIdempotencyKey,
  postProblem,
  readAccounts,
  readConnection,
  readError,
  readProfiles,
  readValidation,
  redact,
  sosialCall,
  sosialConfig,
  sosialPostKey,
  type PostInput,
} from "@/lib/social/sosial";

/**
 * SosialAPI, faked at the network boundary: the assertions are on the call
 * that would reach Sosial, and on reading answers in the shapes it may send.
 */

const KEY = "sos_payg_exampleexampleexample";
const NOW = new Date("2026-12-22T05:00:00Z");

let calls: { url: string; init: RequestInit }[] = [];
let answer: () => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  answer = () => Response.json({ id: "post_1", status: "scheduled" });
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    return answer();
  });
});

const base: PostInput = {
  content: "Gold holds the range ahead of US data.",
  targets: [{ platform: "threads", accountId: "acc_1" }],
  media: [],
  when: null,
};

test("nothing is called without the key, with a malformed key, or with the off switch", () => {
  expect(sosialConfig({})).toEqual({ off: "SOSIAL_API_KEY is not set." });
  expect(sosialConfig({ SOSIAL_API_KEY: "abc" })).toEqual({
    off: "SOSIAL_API_KEY does not look like a Sosial key (sos_payg_…).",
  });
  expect(sosialConfig({ SOSIAL_API_KEY: KEY, SOSIAL_OFF: "1" })).toEqual({ off: "SOSIAL_OFF is set." });
  expect(sosialConfig({ SOSIAL_API_KEY: ` ${KEY} `, SOSIAL_OFF: "0" })).toEqual({ key: KEY });
});

test("the server key must be long enough to be one", () => {
  expect(sosialPostKey({ SOSIAL_POST_KEY: "short" })).toBeNull();
  expect(sosialPostKey({ SOSIAL_POST_KEY: "x".repeat(32) })).toBe("x".repeat(32));
});

test("a call sends the bearer key and the idempotency key, and errors never echo the key", async () => {
  const ok = await sosialCall({ key: KEY }, "POST", "/posts", { content: "hi" }, "hq-post-1");
  expect(ok.ok).toBe(true);
  expect(calls[0].url).toBe("https://api.sosial.app/v2/posts");
  const headers = calls[0].init.headers as Record<string, string>;
  expect(headers.Authorization).toBe(`Bearer ${KEY}`);
  expect(headers["Idempotency-Key"]).toBe("hq-post-1");

  answer = () => Response.json({ error: { code: "invalid_api_key", message: `bad ${KEY}` } }, { status: 401 });
  const bad = await sosialCall({ key: KEY }, "GET", "/me");
  expect(bad).toEqual({
    ok: false,
    status: 401,
    code: "invalid_api_key",
    reason: "Sosial does not accept the API key. Check SOSIAL_API_KEY in Vercel.",
  });
  expect(redact(`key ${KEY} and Bearer abc`)).toBe("key sos_… and Bearer …");
});

test("a lost connection says a post may still have gone out, and is not retried", async () => {
  vi.stubGlobal("fetch", async () => {
    calls.push({ url: "x", init: {} });
    throw new Error("socket hang up");
  });
  const r = await sosialCall({ key: KEY }, "POST", "/posts", {}, "k");
  expect(r.ok).toBe(false);
  expect(!r.ok && r.reason).toMatch(/may still have gone out/);
  expect(calls).toHaveLength(1);
});

test("error bodies in the shapes Sosial may use", () => {
  expect(readError(402, { code: "insufficient_balance" }).reason).toMatch(/wallet is empty/);
  expect(readError(422, { error: "validation_failed", message: "content too long" })).toEqual({
    code: "validation_failed",
    reason: "content too long",
  });
  expect(readError(500, null).reason).toBe("Sosial answered 500.");
});

test("profiles, accounts and connections are read bare or under data", () => {
  expect(readProfiles({ data: [{ id: "p1", name: "Mastery Signal", externalId: "mastery-signal" }] })).toEqual([
    { id: "p1", name: "Mastery Signal", externalId: "mastery-signal" },
  ]);
  expect(readProfiles([{ _id: "p2" }])).toEqual([{ id: "p2", name: "p2", externalId: null }]);
  expect(readAccounts({ accounts: [{ id: "a1", platform: "TikTok", username: "asrizulzali" }] })).toEqual([
    { id: "a1", platform: "tiktok", name: "asrizulzali", username: "asrizulzali", status: null },
  ]);
  const c = readConnection({
    data: { id: "c1", status: "awaiting_selection", authUrl: "javascript:alert(1)", options: [{ id: "pg1", name: "Mastery" }] },
  });
  expect(c).toEqual({ id: "c1", status: "awaiting_selection", authUrl: null, options: [{ id: "pg1", name: "Mastery" }], accountIds: [] });
  expect(readConnection({})).toBeNull();
});

test("what Sosial would refuse is caught first", () => {
  expect(postProblem({ ...base, targets: [] }, NOW)).toBe("Tick at least one account.");
  expect(postProblem({ ...base, targets: [{ platform: "instagram", accountId: "a" }] }, NOW)).toBe(
    "Instagram needs a picture or video.",
  );
  expect(postProblem({ ...base, content: "x".repeat(501) }, NOW)).toBe("Threads takes 500 characters at most.");
  expect(postProblem({ ...base, media: [{ type: "image", url: "http://x/a.png" }] }, NOW)).toBe(
    "Media must be public https addresses.",
  );
  expect(postProblem({ ...base, when: new Date(NOW.getTime() + 91 * 86_400_000) }, NOW)).toMatch(/90 days/);
  expect(postProblem({ ...base, when: new Date(NOW.getTime() - 1000) }, NOW)).toMatch(/a minute from now/);
  expect(postProblem(base, NOW)).toBeNull();
});

test("TikTok needs a privacy choice, and Asri's own two ticks to publish", () => {
  const tiktok: PostInput = {
    ...base,
    targets: [{ platform: "tiktok", accountId: "t1" }],
    media: [{ type: "video", url: "https://cdn.example.com/v.mp4" }],
  };
  expect(postProblem(tiktok, NOW)).toBe("Choose who can see the TikTok post.");
  const settings = {
    privacy: "PUBLIC_TO_EVERYONE" as const,
    allowComment: true,
    allowDuet: false,
    allowStitch: false,
    previewConfirmed: false,
    consentGiven: false,
  };
  expect(postProblem({ ...tiktok, tiktok: settings }, NOW)).toBeNull(); // a draft
  expect(postProblem({ ...tiktok, tiktok: settings, when: "now" }, NOW)).toMatch(/agree to publish/);
  const body = postBody({ ...tiktok, tiktok: { ...settings, previewConfirmed: true, consentGiven: true }, when: "now" });
  expect(body).toEqual({
    content: base.content,
    platforms: [{ platform: "tiktok", accountId: "t1" }],
    mediaItems: [{ type: "video", url: "https://cdn.example.com/v.mp4" }],
    tiktokSettings: {
      privacy_level: "PUBLIC_TO_EVERYONE",
      allow_comment: true,
      allow_duet: false,
      allow_stitch: false,
      content_preview_confirmed: true,
      express_consent_given: true,
    },
    publishNow: true,
  });
});

test("draft, schedule and reel bodies", () => {
  expect(postBody(base)).toEqual({ content: base.content, platforms: [{ platform: "threads", accountId: "acc_1" }] });
  const at = new Date("2027-01-07T13:00:00Z");
  expect(postBody({ ...base, when: at }).scheduledFor).toBe("2027-01-07T13:00:00.000Z");
  expect(
    postBody({ ...base, targets: [{ platform: "instagram", accountId: "ig" }], instagramKind: "reel" }).platforms,
  ).toEqual([{ platform: "instagram", accountId: "ig", platformSpecificData: { contentType: "reel" } }]);
});

test("helpers: Malaysia time, media kind, idempotency key, validation", () => {
  expect(malaysiaTime("2027-01-07T21:00")?.toISOString()).toBe("2027-01-07T13:00:00.000Z");
  expect(malaysiaTime("tomorrow")).toBeNull();
  expect(mediaType("https://x/a.MP4?sig=1")).toBe("video");
  expect(mediaType("https://x/a.png")).toBe("image");
  expect(postIdempotencyKey("ab-12/../x")).toBe("hq-post-ab-12x");
  expect(readValidation({ valid: true, estimatedCostMicros: 10000 })).toEqual({
    valid: true,
    problems: [],
    warnings: [],
    costMicros: 10000,
  });
  expect(readValidation({ valid: false, problems: [{ message: "no media" }] }).problems).toEqual(["no media"]);
});

test("an automation's JSON becomes a post, or says what is missing", () => {
  expect(postFromJson({ content: "x" })).toMatch(/targets/);
  const p = postFromJson({
    content: "x",
    targets: [{ platform: "threads", accountId: "a" }, { platform: "myspace", accountId: "b" }],
    media: ["https://x/v.mov"],
    scheduledFor: "2027-01-07T13:00:00Z",
  });
  expect(p).toMatchObject({
    targets: [{ platform: "threads", accountId: "a" }],
    media: [{ type: "video", url: "https://x/v.mov" }],
  });
  expect(postFromJson({ targets: [{ platform: "x", accountId: "a" }], content: "" })).toMatch(/targets/);
  expect(postFromJson({ targets: [{ platform: "threads", accountId: "a" }], scheduledFor: "soon" })).toBe(
    "scheduledFor is not a date.",
  );
});
