import { createHmac, randomInt } from "node:crypto";
import { Resend } from "resend";
import { serviceClient } from "@/lib/supabase";
import { adminSecret, same, startSession } from "@/lib/hq-admin";

/**
 * Signing in to HQ admin by email. Asri types his address; if it is
 * HQ_ADMIN_EMAIL, a six-digit code goes to it. The code works once, for ten
 * minutes, for five tries, and only its HMAC is stored. Whatever address is
 * typed, the page says the same thing, so it never tells a stranger which
 * address is the admin's.
 */

export const CODE_MINUTES = 10;
export const MAX_TRIES = 5;
/** Codes a single address can ask for in any fifteen minutes. */
export const MAX_SENDS = 3;

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function adminEmail(): string | null {
  const e = normaliseEmail(process.env.HQ_ADMIN_EMAIL ?? "");
  return e.includes("@") ? e : null;
}

export function makeCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function codeHash(secret: string, email: string, code: string): string {
  return createHmac("sha256", secret).update(`hq-login.${normaliseEmail(email)}.${code.trim()}`).digest("hex");
}

/** Digits only, exactly six. */
export function cleanCode(typed: string): string | null {
  const digits = typed.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}

export type SendResult = "sent" | "ignored" | "too-many" | "not-configured";

export async function sendLoginCode(typedEmail: string): Promise<SendResult> {
  const secret = adminSecret();
  const admin = adminEmail();
  if (!secret || !admin || !process.env.RESEND_API_KEY || !process.env.RESEND_FROM) return "not-configured";
  const email = normaliseEmail(typedEmail);
  if (!same(email, admin)) return "ignored";

  const db = serviceClient();
  const since = new Date(Date.now() - 15 * 60_000).toISOString();
  const { count, error: countError } = await db
    .from("admin_login_codes")
    .select("id", { count: "exact", head: true })
    .eq("email", email)
    .gte("created_at", since);
  if (countError) throw countError;
  if ((count ?? 0) >= MAX_SENDS) return "too-many";

  const code = makeCode();
  const { error } = await db.from("admin_login_codes").insert({
    email,
    code_hash: codeHash(secret, email, code),
    expires_at: new Date(Date.now() + CODE_MINUTES * 60_000).toISOString(),
  });
  if (error) throw error;

  const sent = await new Resend(process.env.RESEND_API_KEY).emails.send({
    from: process.env.RESEND_FROM,
    to: email,
    subject: `${code} is your HQ sign-in code`,
    text: `Your HQ admin sign-in code is ${code}.\n\nIt works once, for ${CODE_MINUTES} minutes. If you did not ask for it, ignore this email: nobody can sign in without the code.`,
  });
  if (sent.error) throw new Error(`login code: resend refused it (${sent.error.message})`);
  return "sent";
}

/** Checks a typed code and starts a session when it is right. */
export async function verifyLoginCode(typedEmail: string, typedCode: string): Promise<boolean> {
  const secret = adminSecret();
  const admin = adminEmail();
  const code = cleanCode(typedCode);
  if (!secret || !admin || !code) return false;
  const email = normaliseEmail(typedEmail);
  if (!same(email, admin)) return false;

  const db = serviceClient();
  const { data, error } = await db
    .from("admin_login_codes")
    .select("id, code_hash, attempts, expires_at")
    .eq("email", email)
    .is("used_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.attempts >= MAX_TRIES) return false;

  if (!same(data.code_hash as string, codeHash(secret, email, code))) {
    await db.from("admin_login_codes").update({ attempts: (data.attempts as number) + 1 }).eq("id", data.id);
    return false;
  }
  await db.from("admin_login_codes").update({ used_at: new Date().toISOString() }).eq("id", data.id);
  await startSession();
  return true;
}
