import { isAdmin } from "@/lib/hq-admin";
import { authorised } from "@/lib/record-feed";
import {
  checkGroup,
  masteryTelegramConfig,
  postKey,
  postFromJson,
  postOptions,
  problem,
  sendToGroup,
  type Post,
} from "@/lib/telegram/mastery";

/**
 * HQ's way to post to the Mastery Signal Telegram group through Mastery's bot.
 *
 *   GET  /api/hq/telegram            are the settings there (never their values)
 *   GET  /api/hq/telegram?check=1    asks Telegram which bot and which group,
 *                                    and whether the bot is an admin; posts nothing
 *   POST /api/hq/telegram            posts one message, picture or poll
 *
 * Who may call it: the HQ admin (the signed-in session cookie), or a server
 * holding MASTERY_TELEGRAM_POST_KEY as `Authorization: Bearer <key>`. Anyone
 * else gets 401. Posting speaks to two thousand people in Mastery's name, so
 * there is no unauthenticated path, not even a dry run.
 *
 * POST, as JSON:
 *   { "kind": "message", "text": "…" }
 *   { "kind": "photo", "photoUrl": "https://…", "caption": "…" }
 *   { "kind": "poll", "question": "…", "options": ["Buy", "Sell", "Wait"] }
 * Each also takes "html": true (Telegram HTML), "silent": true, "topicId": n.
 *
 * POST, as multipart/form-data, for a picture made on the spot:
 *   kind=photo-file, photo=<file>, caption=…, html=1, silent=1, topicId=n
 *
 * Answers { ok: true, messageId } or { error } with the reason. A 502 that
 * says Telegram could not be reached may still have posted: look at the
 * group before sending again (nothing here retries, on purpose).
 */

export const dynamic = "force-dynamic";

async function allowed(request: Request): Promise<boolean> {
  const key = postKey(process.env);
  const header = request.headers.get("authorization");
  if (key && header && authorised(header, key)) return true;
  return isAdmin();
}

function config() {
  return masteryTelegramConfig(process.env);
}

export async function GET(request: Request): Promise<Response> {
  if (!(await allowed(request))) return Response.json({ error: "Unauthorised" }, { status: 401 });

  const settings = config();
  if ("off" in settings) return Response.json({ configured: false, reason: settings.off });

  const url = new URL(request.url);
  if (url.searchParams.get("check") !== "1") {
    return Response.json({ configured: true, topic: settings.topicId ?? "General" });
  }

  const check = await checkGroup(settings);
  if (!check.ok) return Response.json({ configured: true, ...check }, { status: 502 });
  return Response.json({ configured: true, ...check });
}

async function readRequest(request: Request): Promise<Post | string> {
  const type = request.headers.get("content-type") ?? "";
  if (type.startsWith("multipart/form-data")) {
    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return "The form could not be read.";
    }
    const photo = form.get("photo");
    if (form.get("kind") !== "photo-file" || !(photo instanceof Blob)) {
      return 'A form upload needs kind=photo-file and a "photo" file.';
    }
    const caption = form.get("caption");
    return {
      kind: "photo-file",
      photo,
      filename: photo instanceof File && photo.name ? photo.name : "picture.png",
      ...(typeof caption === "string" && caption ? { caption } : {}),
      ...postOptions(Object.fromEntries(form.entries())),
    };
  }
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return "Send JSON, or a multipart form for a picture file.";
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "Send a JSON object.";
  return postFromJson(raw as Record<string, unknown>);
}

export async function POST(request: Request): Promise<Response> {
  if (!(await allowed(request))) return Response.json({ error: "Unauthorised" }, { status: 401 });

  const settings = config();
  if ("off" in settings) return Response.json({ error: settings.off }, { status: 503 });

  const post = await readRequest(request);
  if (typeof post === "string") return Response.json({ error: post }, { status: 400 });
  const why = problem(post);
  if (why) return Response.json({ error: why }, { status: 400 });

  const sent = await sendToGroup(post, settings);
  if (sent.ok) return Response.json({ ok: true, messageId: sent.messageId });

  console.error(`hq telegram: ${post.kind} not posted — ${sent.reason}`);
  // Telegram's 4xx (bad chat, bot not admin, bad HTML) is passed on as 502
  // with its reason: the fault is in the settings or the post, not in HQ.
  return Response.json({ error: sent.reason }, { status: 502 });
}
