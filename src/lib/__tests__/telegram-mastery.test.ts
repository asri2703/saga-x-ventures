import { beforeEach, expect, test, vi } from "vitest";
import {
  checkGroup,
  masteryTelegramConfig,
  postFromJson,
  postKey,
  problem,
  redact,
  sendToGroup,
  telegramCall,
  type MasteryTelegramConfig,
} from "@/lib/telegram/mastery";

/**
 * Posting to the Mastery Signal group. Telegram is faked at the network
 * boundary, so the assertions are on the call that would reach it.
 */

const TOKEN = "123456789:AAEexampleexampleexampleexample_ab";
const CONFIG: MasteryTelegramConfig = { token: TOKEN, chatId: "-1001234567890", topicId: null };

let calls: { url: string; body: unknown }[] = [];
let answer: (url: string) => Response | Promise<Response>;

beforeEach(() => {
  calls = [];
  answer = () => Response.json({ ok: true, result: { message_id: 42 } });
  vi.stubGlobal("fetch", async (url: string, init?: { body?: unknown }) => {
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : init?.body;
    calls.push({ url: String(url), body });
    return answer(String(url));
  });
});

test("nothing posts without the token, the chat, or with the off switch", () => {
  expect(masteryTelegramConfig({})).toEqual({ off: "MASTERY_BOT_TOKEN is not set." });
  expect(masteryTelegramConfig({ MASTERY_BOT_TOKEN: TOKEN })).toEqual({
    off: "MASTERY_TELEGRAM_CHAT_ID is not set.",
  });
  expect(
    masteryTelegramConfig({ MASTERY_BOT_TOKEN: TOKEN, MASTERY_TELEGRAM_CHAT_ID: "-1001", MASTERY_TELEGRAM_OFF: "1" }),
  ).toEqual({ off: "MASTERY_TELEGRAM_OFF is set." });
});

test("a malformed token is refused without repeating it", () => {
  const result = masteryTelegramConfig({ MASTERY_BOT_TOKEN: "not-a-token-at-all", MASTERY_TELEGRAM_CHAT_ID: "@masterycommunity" });
  expect(result).toEqual({ off: "MASTERY_BOT_TOKEN does not look like a bot token." });
  expect(JSON.stringify(result)).not.toContain("not-a-token-at-all");
});

test("the chat can be a numeric id or a public @username, and a topic is optional", () => {
  expect(masteryTelegramConfig({ MASTERY_BOT_TOKEN: TOKEN, MASTERY_TELEGRAM_CHAT_ID: "-1001234567890" })).toEqual({
    token: TOKEN,
    chatId: "-1001234567890",
    topicId: null,
  });
  expect(
    masteryTelegramConfig({
      MASTERY_BOT_TOKEN: TOKEN,
      MASTERY_TELEGRAM_CHAT_ID: "@masterycommunity",
      MASTERY_TELEGRAM_TOPIC_ID: "7",
    }),
  ).toEqual({ token: TOKEN, chatId: "@masterycommunity", topicId: 7 });
  expect(masteryTelegramConfig({ MASTERY_BOT_TOKEN: TOKEN, MASTERY_TELEGRAM_CHAT_ID: "the group" })).toHaveProperty("off");
});

test("the server key only counts when it is long enough", () => {
  expect(postKey({ MASTERY_TELEGRAM_POST_KEY: "short" })).toBeNull();
  expect(postKey({ MASTERY_TELEGRAM_POST_KEY: "k".repeat(32) })).toBe("k".repeat(32));
});

test("bad posts are stopped before Telegram sees them", () => {
  expect(problem({ kind: "message", text: "   " })).toBe("The message is empty.");
  expect(problem({ kind: "message", text: "x".repeat(4097) })).toMatch(/4096/);
  expect(problem({ kind: "photo", photoUrl: "http://example.com/a.png" })).toMatch(/https/);
  expect(problem({ kind: "photo", photoUrl: "https://example.com/a.png", caption: "x".repeat(1025) })).toMatch(/1024/);
  expect(problem({ kind: "poll", question: "Gold today?", options: ["Buy"] })).toMatch(/2 to 10/);
  expect(problem({ kind: "poll", question: "Gold today?", options: ["Buy", "buy"] })).toMatch(/same/);
  expect(problem({ kind: "poll", question: "Gold today?", options: ["Buy", " "] })).toMatch(/empty/);
  expect(
    problem({ kind: "photo-file", photo: new Blob(["x"], { type: "application/pdf" }), filename: "a.pdf" }),
  ).toMatch(/PNG/);
  expect(problem({ kind: "poll", question: "Gold today?", options: ["Buy", "Sell", "Wait"] })).toBeNull();
});

test("a JSON body becomes a post, and an unknown kind says what is allowed", () => {
  expect(postFromJson({ kind: "message", text: "Hi", silent: true, topicId: 3 })).toEqual({
    kind: "message",
    text: "Hi",
    silent: true,
    topicId: 3,
  });
  expect(postFromJson({ kind: "story" })).toMatch(/message, photo, poll/);
});

test("a poll goes as sendPoll with answer objects, anonymous by default", () => {
  const { method, body } = telegramCall(
    { kind: "poll", question: " Where is gold heading today? ", options: ["Up", "Down", "Not sure"] },
    CONFIG,
  );
  expect(method).toBe("sendPoll");
  expect(body).toEqual({
    chat_id: "-1001234567890",
    question: "Where is gold heading today?",
    options: [{ text: "Up" }, { text: "Down" }, { text: "Not sure" }],
    is_anonymous: true,
  });
});

test("the configured topic is used unless the post names another", () => {
  const withTopic = { ...CONFIG, topicId: 5 };
  expect(telegramCall({ kind: "message", text: "a" }, withTopic).body).toMatchObject({ message_thread_id: 5 });
  expect(telegramCall({ kind: "message", text: "a", topicId: 9 }, withTopic).body).toMatchObject({
    message_thread_id: 9,
  });
  expect(telegramCall({ kind: "message", text: "a" }, CONFIG).body).not.toHaveProperty("message_thread_id");
});

test("HTML is only switched on when asked for", () => {
  expect(telegramCall({ kind: "message", text: "<b>a</b>" }, CONFIG).body).not.toHaveProperty("parse_mode");
  expect(telegramCall({ kind: "message", text: "<b>a</b>", html: true }, CONFIG).body).toMatchObject({
    parse_mode: "HTML",
  });
});

test("a picture file is uploaded as multipart with its caption", () => {
  const { method, body } = telegramCall(
    { kind: "photo-file", photo: new Blob(["png"], { type: "image/png" }), filename: "note.png", caption: "Morning note" },
    CONFIG,
  );
  expect(method).toBe("sendPhoto");
  expect(body).toBeInstanceOf(FormData);
  const form = body as FormData;
  expect(form.get("chat_id")).toBe("-1001234567890");
  expect(form.get("caption")).toBe("Morning note");
  expect(form.get("photo")).toBeInstanceOf(Blob);
});

test("a sent post returns Telegram's message id", async () => {
  const result = await sendToGroup({ kind: "message", text: "Good morning" }, CONFIG);
  expect(result).toEqual({ ok: true, messageId: 42 });
  expect(calls).toHaveLength(1);
  expect(calls[0].url).toBe(`https://api.telegram.org/bot${TOKEN}/sendMessage`);
});

test("a refusal is reported once, with Telegram's reason, and never retried", async () => {
  answer = () => Response.json({ ok: false, description: "Bad Request: chat not found" }, { status: 400 });
  const result = await sendToGroup({ kind: "message", text: "Hi" }, CONFIG);
  expect(result).toEqual({ ok: false, status: 400, reason: "Bad Request: chat not found" });
  expect(calls).toHaveLength(1);
});

test("a dropped connection is not retried, and the token never leaks into the reason", async () => {
  answer = () => {
    throw new Error(`fetch failed for https://api.telegram.org/bot${TOKEN}/sendMessage`);
  };
  const result = await sendToGroup({ kind: "message", text: "Hi" }, CONFIG);
  expect(calls).toHaveLength(1);
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.reason).not.toContain(TOKEN);
    expect(result.reason).toMatch(/may have posted/);
  }
});

test("redact hides every copy of the token", () => {
  expect(redact(`a ${TOKEN} b ${TOKEN}`, TOKEN)).toBe("a [token] b [token]");
});

test("the group check reads the bot, the chat and the bot's role, and posts nothing", async () => {
  answer = (url) => {
    if (url.endsWith("/getMe")) return Response.json({ ok: true, result: { id: 1, username: "mastery_signal_bot" } });
    if (url.endsWith("/getChat")) {
      return Response.json({
        ok: true,
        result: { id: -1001234567890, title: "Mastery Signal", type: "supergroup", is_forum: true },
      });
    }
    if (url.endsWith("/getChatMember")) return Response.json({ ok: true, result: { status: "administrator" } });
    return Response.json({ ok: false }, { status: 404 });
  };
  const check = await checkGroup({ ...CONFIG, chatId: "@masterycommunity" });
  expect(check).toEqual({
    ok: true,
    bot: "@mastery_signal_bot",
    chat: { id: -1001234567890, title: "Mastery Signal", type: "supergroup", isForum: true },
    botStatus: "administrator",
    canPost: true,
  });
  expect(calls.every((c) => !/send(Message|Photo|Poll)/.test(c.url))).toBe(true);
});
