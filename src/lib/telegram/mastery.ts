/**
 * Posting to the Mastery Signal Telegram group through Mastery's own bot.
 *
 * Asri asked for this on 21 Dec 2026: the group (2,000+ members, a forum
 * group with only its General topic) should get its daily posts from
 * Mastery's bot, the way the TP HIT cards already arrive, instead of from his
 * own account typed in a browser. The bot ("Mastery bot signal") is already
 * an admin in the group.
 *
 * This is a different bot and a different chat from the order notifications
 * in notify.ts (TELEGRAM_BOT_TOKEN / TELEGRAM_CHAT_ID). Those carry buyers'
 * names and phone numbers to the owner's private chat; this carries public
 * posts to a group. Keeping the settings apart means a mistake in one can
 * never send the other's message to the wrong place.
 *
 * Settings (Vercel, saga-x-ventures, as Secrets):
 *   MASTERY_BOT_TOKEN          the bot's token from @BotFather. Without it nothing posts.
 *   MASTERY_TELEGRAM_CHAT_ID   the group: its numeric id (-100…) or its public @username.
 *   MASTERY_TELEGRAM_TOPIC_ID  optional forum topic to post in; blank means General.
 *   MASTERY_TELEGRAM_POST_KEY  optional, 32+ characters: lets a server (not a
 *                              browser) post with `Authorization: Bearer <key>`.
 *   MASTERY_TELEGRAM_OFF=1     stops all posting, whatever else is set.
 *
 * No retries. The owner notifications retry because a lost message there is
 * worse than a duplicate; here it is the other way round. A connection reset
 * can arrive after Telegram has already posted, and a retry would then put
 * the same post in front of two thousand people twice. A failure is returned
 * to the caller, who can look at the group and decide.
 */

const API = "https://api.telegram.org";

/** Telegram's own limits (core.telegram.org/bots/api). */
export const LIMITS = {
  text: 4096,
  caption: 1024,
  pollQuestion: 300,
  pollOption: 100,
  pollOptionsMin: 2,
  /* Telegram has accepted up to 12 since 2025; 10 is the long-standing
     limit and plenty for a buy/sell/wait poll. */
  pollOptionsMax: 10,
  photoBytes: 10 * 1024 * 1024,
} as const;

export type MasteryTelegramConfig = {
  token: string;
  chatId: string;
  topicId: number | null;
};

function isOff(value: string | undefined): boolean {
  const v = (value ?? "").trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false" && v !== "no";
}

/** A numeric chat id (-1001234567890) or a public @username. */
export function validChatId(value: string): boolean {
  return /^-?\d{5,20}$/.test(value) || /^@[A-Za-z][A-Za-z0-9_]{4,31}$/.test(value);
}

/** The settings, or why posting is off. Pure, so every way of saying no is tested. */
export function masteryTelegramConfig(
  env: Record<string, string | undefined>,
): MasteryTelegramConfig | { off: string } {
  if (isOff(env.MASTERY_TELEGRAM_OFF)) return { off: "MASTERY_TELEGRAM_OFF is set." };
  const token = env.MASTERY_BOT_TOKEN?.trim() ?? "";
  if (!token) return { off: "MASTERY_BOT_TOKEN is not set." };
  if (!/^\d+:[A-Za-z0-9_-]{20,}$/.test(token)) {
    // Said without echoing any of it: the token is a secret even when wrong.
    return { off: "MASTERY_BOT_TOKEN does not look like a bot token." };
  }
  const chatId = env.MASTERY_TELEGRAM_CHAT_ID?.trim() ?? "";
  if (!chatId) return { off: "MASTERY_TELEGRAM_CHAT_ID is not set." };
  if (!validChatId(chatId)) {
    return { off: "MASTERY_TELEGRAM_CHAT_ID should be a number like -100… or an @username." };
  }
  const rawTopic = env.MASTERY_TELEGRAM_TOPIC_ID?.trim() ?? "";
  const topicId = /^\d+$/.test(rawTopic) ? Number(rawTopic) : null;
  return { token, chatId, topicId };
}

/** The server-to-server key, when one is set and long enough to be one. */
export function postKey(env: Record<string, string | undefined>): string | null {
  const key = env.MASTERY_TELEGRAM_POST_KEY?.trim() ?? "";
  return key.length >= 32 ? key : null;
}

/* ------------------------------------------------------------------ *
 * What can be posted
 * ------------------------------------------------------------------ */

export type PostOptions = {
  /** Telegram's HTML formatting (<b>, <i>, <a href>). Plain text when left out. */
  html?: boolean;
  /** Post without a sound on members' phones. */
  silent?: boolean;
  /** A forum topic other than the configured one. */
  topicId?: number;
};

export type Post =
  | ({ kind: "message"; text: string } & PostOptions)
  | ({ kind: "photo"; photoUrl: string; caption?: string } & PostOptions)
  | ({ kind: "photo-file"; photo: Blob; filename: string; caption?: string } & PostOptions)
  | ({
      kind: "poll";
      question: string;
      options: string[];
      anonymous?: boolean;
      multiple?: boolean;
    } & PostOptions);

const chars = (s: string) => [...s].length;

/**
 * Why Telegram would refuse this post, or null when it is fine to send.
 * Checked here first so a bad post is a clear 400 from HQ rather than a
 * Telegram error code, and so nothing half-valid is sent to the group.
 */
export function problem(post: Post): string | null {
  switch (post.kind) {
    case "message": {
      const t = post.text?.trim() ?? "";
      if (!t) return "The message is empty.";
      if (chars(post.text) > LIMITS.text) return `The message is longer than ${LIMITS.text} characters.`;
      return null;
    }
    case "photo": {
      if (!/^https:\/\/\S+$/.test(post.photoUrl ?? "")) return "The picture needs a public https address.";
      if (post.caption && chars(post.caption) > LIMITS.caption) {
        return `The caption is longer than ${LIMITS.caption} characters.`;
      }
      return null;
    }
    case "photo-file": {
      if (!post.photo || post.photo.size === 0) return "The picture file is empty.";
      if (post.photo.size > LIMITS.photoBytes) return "The picture is larger than 10 MB.";
      if (post.photo.type && !/^image\/(png|jpe?g|webp)$/.test(post.photo.type)) {
        return "The picture should be PNG, JPEG or WebP.";
      }
      if (post.caption && chars(post.caption) > LIMITS.caption) {
        return `The caption is longer than ${LIMITS.caption} characters.`;
      }
      return null;
    }
    case "poll": {
      const q = post.question?.trim() ?? "";
      if (!q) return "The poll has no question.";
      if (chars(q) > LIMITS.pollQuestion) return `The poll question is longer than ${LIMITS.pollQuestion} characters.`;
      const options = (post.options ?? []).map((o) => o.trim());
      if (options.length < LIMITS.pollOptionsMin || options.length > LIMITS.pollOptionsMax) {
        return `A poll needs ${LIMITS.pollOptionsMin} to ${LIMITS.pollOptionsMax} answers.`;
      }
      if (options.some((o) => !o)) return "A poll answer is empty.";
      if (options.some((o) => chars(o) > LIMITS.pollOption)) {
        return `A poll answer is longer than ${LIMITS.pollOption} characters.`;
      }
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) {
        return "Two poll answers are the same.";
      }
      return null;
    }
    default:
      return "Unknown kind of post.";
  }
}

/** The flags every kind of post takes, from JSON or a form. */
export function postOptions(raw: Record<string, unknown>): PostOptions {
  const flag = (v: unknown) => v === true || v === "1" || v === "true";
  const topic = Number(raw.topicId);
  return {
    ...(flag(raw.html) ? { html: true } : {}),
    ...(flag(raw.silent) ? { silent: true } : {}),
    ...(Number.isInteger(topic) && topic > 0 ? { topicId: topic } : {}),
  };
}

/** A JSON request body as a post, or why it is not one. */
export function postFromJson(raw: Record<string, unknown>): Post | string {
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  switch (raw.kind) {
    case "message":
      return { kind: "message", text: str(raw.text), ...postOptions(raw) };
    case "photo":
      return {
        kind: "photo",
        photoUrl: str(raw.photoUrl),
        ...(str(raw.caption) ? { caption: str(raw.caption) } : {}),
        ...postOptions(raw),
      };
    case "poll":
      return {
        kind: "poll",
        question: str(raw.question),
        options: Array.isArray(raw.options) ? raw.options.map(str) : [],
        ...(raw.anonymous === false ? { anonymous: false } : {}),
        ...(raw.multiple === true ? { multiple: true } : {}),
        ...postOptions(raw),
      };
    default:
      return 'Say what to post: "kind" is message, photo, poll, or photo-file (multipart).';
  }
}

export type TelegramCall = { method: string; body: Record<string, unknown> | FormData };

/** The Bot API call for a post. Pure apart from building FormData. */
export function telegramCall(post: Post, config: MasteryTelegramConfig): TelegramCall {
  const topic = post.topicId ?? config.topicId;
  const common: Record<string, unknown> = { chat_id: config.chatId };
  if (topic) common.message_thread_id = topic;
  if (post.silent) common.disable_notification = true;

  switch (post.kind) {
    case "message":
      return {
        method: "sendMessage",
        body: { ...common, text: post.text, ...(post.html ? { parse_mode: "HTML" } : {}) },
      };
    case "photo":
      return {
        method: "sendPhoto",
        body: {
          ...common,
          photo: post.photoUrl,
          ...(post.caption ? { caption: post.caption } : {}),
          ...(post.caption && post.html ? { parse_mode: "HTML" } : {}),
        },
      };
    case "photo-file": {
      const form = new FormData();
      for (const [k, v] of Object.entries(common)) form.set(k, String(v));
      form.set("photo", post.photo, post.filename || "picture.png");
      if (post.caption) form.set("caption", post.caption);
      if (post.caption && post.html) form.set("parse_mode", "HTML");
      return { method: "sendPhoto", body: form };
    }
    case "poll":
      return {
        method: "sendPoll",
        body: {
          ...common,
          question: post.question.trim(),
          // Bot API 7.3+ takes options as InputPollOption objects.
          options: post.options.map((o) => ({ text: o.trim() })),
          is_anonymous: post.anonymous ?? true,
          ...(post.multiple ? { allows_multiple_answers: true } : {}),
        },
      };
  }
}

export type SendResult =
  | { ok: true; messageId: number }
  | { ok: false; status: number; reason: string };

/**
 * Removes the token from anything that might be logged or returned. Telegram
 * puts it in the URL, and fetch errors can quote the URL.
 */
export function redact(text: string, token: string): string {
  return token ? text.split(token).join("[token]") : text;
}

async function call(
  config: MasteryTelegramConfig,
  method: string,
  body: Record<string, unknown> | FormData,
): Promise<{ status: number; json: { ok?: boolean; result?: unknown; description?: string } | null }> {
  const isForm = body instanceof FormData;
  const response = await fetch(`${API}/bot${config.token}/${method}`, {
    method: "POST",
    headers: isForm ? undefined : { "Content-Type": "application/json" },
    body: isForm ? body : JSON.stringify(body),
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    // An HTML error page from a proxy; the status says enough.
  }
  return { status: response.status, json };
}

/** Sends one post to the group. Never throws, never retries (see the top of this file). */
export async function sendToGroup(post: Post, config: MasteryTelegramConfig): Promise<SendResult> {
  const { method, body } = telegramCall(post, config);
  try {
    const { status, json } = await call(config, method, body);
    if (json?.ok) {
      const messageId = (json.result as { message_id?: number } | undefined)?.message_id ?? 0;
      return { ok: true, messageId };
    }
    return {
      ok: false,
      status,
      reason: redact(json?.description ?? `Telegram answered ${status}`, config.token),
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      reason: `Could not reach Telegram (${redact(String(error), config.token)}). Check the group before sending again: it may have posted.`,
    };
  }
}

export type GroupCheck =
  | {
      ok: true;
      bot: string;
      chat: { id: number; title: string; type: string; isForum: boolean };
      botStatus: string;
      canPost: boolean;
    }
  | { ok: false; reason: string };

/**
 * Reads, never posts: which bot the token belongs to, which chat the id
 * points at (and its numeric id, when an @username was given), and whether
 * the bot is an admin there. This is how the settings are checked without
 * putting a test message in front of the group.
 */
export async function checkGroup(config: MasteryTelegramConfig): Promise<GroupCheck> {
  try {
    const me = await call(config, "getMe", {});
    if (!me.json?.ok) {
      return { ok: false, reason: redact(me.json?.description ?? `getMe answered ${me.status}`, config.token) };
    }
    const bot = me.json.result as { id: number; username?: string };

    const chat = await call(config, "getChat", { chat_id: config.chatId });
    if (!chat.json?.ok) {
      return {
        ok: false,
        reason: redact(chat.json?.description ?? `getChat answered ${chat.status}`, config.token),
      };
    }
    const c = chat.json.result as { id: number; title?: string; type: string; is_forum?: boolean };

    const member = await call(config, "getChatMember", { chat_id: config.chatId, user_id: bot.id });
    const m = (member.json?.ok ? member.json.result : null) as
      | { status: string; can_post_messages?: boolean }
      | null;
    const botStatus = m?.status ?? "unknown";

    return {
      ok: true,
      bot: bot.username ? `@${bot.username}` : String(bot.id),
      chat: { id: c.id, title: c.title ?? "", type: c.type, isForum: c.is_forum === true },
      botStatus,
      // In a group, an admin can always post; a plain member can post only
      // if the group lets members talk, which this one does not.
      canPost: botStatus === "creator" || botStatus === "administrator",
    };
  } catch (error) {
    return { ok: false, reason: `Could not reach Telegram (${redact(String(error), config.token)}).` };
  }
}
