import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

/**
 * The HQ admin: one person, Asri. Reading HQ is public; /admin and every
 * write (insights, articles, pictures, brands, API keys) need a session.
 *
 * He signs in with a six-digit code emailed to HQ_ADMIN_EMAIL (admin-login.ts).
 * HQ_ADMIN_KEY stays as the server's signing secret, and as a fallback way in
 * for when email is down. The session cookie holds an expiry and an HMAC of
 * it under that secret, never the key itself, so it cannot be forged or
 * stretched. Every server action checks it again: hiding a button is not a
 * security boundary.
 */

const COOKIE = "hq_admin";
export const SESSION_DAYS = 30;

function adminKey(): string | null {
  const key = process.env.HQ_ADMIN_KEY?.trim();
  return key && key.length >= 16 ? key : null;
}

/** The secret the session and login codes are signed with. */
export function adminSecret(): string | null {
  return adminKey();
}

export function adminConfigured(): boolean {
  return adminKey() !== null;
}

function sign(secret: string, payload: string): string {
  return createHmac("sha256", secret).update(payload).digest("hex");
}

export function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "<expiry ms>.<hmac>": what the cookie holds. */
export function sessionValue(secret: string, expiresAt: number): string {
  return `${expiresAt}.${sign(secret, `hq-admin-v2.${expiresAt}`)}`;
}

/** True when the cookie was signed with this secret and has not expired. */
export function validSession(secret: string, value: string | undefined, now: number): boolean {
  if (!value) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const expiresAt = Number(value.slice(0, dot));
  if (!Number.isFinite(expiresAt) || expiresAt <= now) return false;
  return same(value, sessionValue(secret, expiresAt));
}

export async function isAdmin(): Promise<boolean> {
  const secret = adminKey();
  if (!secret) return false;
  return validSession(secret, (await cookies()).get(COOKIE)?.value, Date.now());
}

/** Throws unless the request carries a valid admin session. */
export async function requireAdmin(): Promise<void> {
  if (!(await isAdmin())) throw new Error("Sign in to HQ admin first.");
}

/** Starts a session on this browser. Only called after a code or the key checked out. */
export async function startSession(): Promise<void> {
  const secret = adminKey();
  if (!secret) throw new Error("HQ_ADMIN_KEY is not set");
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  (await cookies()).set(COOKIE, sessionValue(secret, Date.now() + maxAge * 1000), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge,
  });
}

/** The fallback: the typed key. True and signed in when it matches. */
export async function signInWithKey(typed: string): Promise<boolean> {
  const key = adminKey();
  if (!key || !same(typed.trim(), key)) return false;
  await startSession();
  return true;
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
