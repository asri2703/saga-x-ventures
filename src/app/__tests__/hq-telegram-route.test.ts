import { beforeEach, expect, test, vi } from "vitest";

/**
 * Who may post to the Mastery Signal group through HQ. The session check is
 * faked; the key check, the settings and the validation are real, and
 * Telegram is faked at the network boundary.
 */

let admin = false;
vi.mock("@/lib/hq-admin", () => ({ isAdmin: async () => admin }));

const TOKEN = "123456789:AAEexampleexampleexampleexample_ab";
const KEY = "k".repeat(40);
let calls: string[] = [];

const { GET, POST } = await import("@/app/api/hq/telegram/route");

const post = (body: unknown, auth?: string) =>
  new Request("https://apps.sagaxventures.com/api/hq/telegram", {
    method: "POST",
    headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
    body: JSON.stringify(body),
  });

beforeEach(() => {
  admin = false;
  calls = [];
  process.env.MASTERY_BOT_TOKEN = TOKEN;
  process.env.MASTERY_TELEGRAM_CHAT_ID = "-1001234567890";
  process.env.MASTERY_TELEGRAM_POST_KEY = KEY;
  delete process.env.MASTERY_TELEGRAM_OFF;
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(String(url));
    return Response.json({ ok: true, result: { message_id: 7 } });
  });
});

test("a stranger cannot post, and nothing reaches Telegram", async () => {
  const response = await POST(post({ kind: "message", text: "Hi" }));
  expect(response.status).toBe(401);
  expect(calls).toHaveLength(0);
});

test("a wrong key is refused", async () => {
  const response = await POST(post({ kind: "message", text: "Hi" }, `Bearer ${"x".repeat(40)}`));
  expect(response.status).toBe(401);
  expect(calls).toHaveLength(0);
});

test("the signed-in admin can post", async () => {
  admin = true;
  const response = await POST(post({ kind: "message", text: "Good morning, Mastery" }));
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, messageId: 7 });
  expect(calls[0]).toContain("/sendMessage");
});

test("a server with the key can post a poll", async () => {
  const response = await POST(
    post({ kind: "poll", question: "Gold today?", options: ["Up", "Down", "Not sure"] }, `Bearer ${KEY}`),
  );
  expect(response.status).toBe(200);
  expect(calls[0]).toContain("/sendPoll");
});

test("a bad post is a 400 and is not sent", async () => {
  admin = true;
  const response = await POST(post({ kind: "poll", question: "Gold?", options: ["Up"] }));
  expect(response.status).toBe(400);
  expect(calls).toHaveLength(0);
});

test("with the off switch nothing posts", async () => {
  admin = true;
  process.env.MASTERY_TELEGRAM_OFF = "1";
  const response = await POST(post({ kind: "message", text: "Hi" }));
  expect(response.status).toBe(503);
  expect(calls).toHaveLength(0);
});

test("the status never shows the token", async () => {
  admin = true;
  const response = await GET(new Request("https://apps.sagaxventures.com/api/hq/telegram"));
  const text = await response.text();
  expect(JSON.parse(text)).toEqual({ configured: true, topic: "General" });
  expect(text).not.toContain(TOKEN);
  expect(calls).toHaveLength(0);
});
