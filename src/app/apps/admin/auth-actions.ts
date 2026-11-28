"use server";

import { redirect } from "next/navigation";
import { sendLoginCode, verifyLoginCode } from "@/lib/admin-login";
import { hqBase } from "@/lib/hq";
import { signInWithKey, signOut } from "@/lib/hq-admin";

export type LoginState = { step: "email" | "code"; email: string; error: string | null; note: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v : "";
};

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function sendCodeAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  const email = text(form, "email").trim().slice(0, 200);
  if (!email.includes("@")) return { step: "email", email, error: "Type your email address.", note: null };
  try {
    const result = await sendLoginCode(email);
    if (result === "not-configured") {
      return {
        step: "email",
        email,
        error: "Email sign-in is not set up: HQ_ADMIN_EMAIL, RESEND_API_KEY and RESEND_FROM are needed. Use the admin key below for now.",
        note: null,
      };
    }
    if (result === "too-many") {
      return { step: "code", email, error: "Three codes were sent in the last 15 minutes. Use the latest one, or wait.", note: null };
    }
  } catch (error) {
    console.error("admin login: could not send a code", error);
    return { step: "email", email, error: "The code could not be sent just now. Try again, or use the admin key.", note: null };
  }
  // Same answer whether or not the address is the admin's.
  return { step: "code", email, error: null, note: `If ${email} is the admin address, a six-digit code is on its way. It works for 10 minutes.` };
}

export async function verifyCodeAction(prev: LoginState, form: FormData): Promise<LoginState> {
  const email = text(form, "email") || prev.email;
  let ok = false;
  try {
    ok = await verifyLoginCode(email, text(form, "code"));
  } catch (error) {
    console.error("admin login: could not check a code", error);
    return { step: "code", email, error: "Could not check the code just now. Try again.", note: null };
  }
  if (!ok) {
    await pause(600);
    return { step: "code", email, error: "That code is not right, or it has expired. Ask for a new one if needed.", note: null };
  }
  redirect(`${await hqBase()}/admin`);
}

export type KeyState = { error: string | null };

export async function keySignInAction(_prev: KeyState, form: FormData): Promise<KeyState> {
  const ok = await signInWithKey(text(form, "key"));
  if (!ok) {
    await pause(800);
    return { error: "That key is not right." };
  }
  redirect(`${await hqBase()}/admin`);
}

export async function signOutAction(): Promise<void> {
  await signOut();
  redirect(`${await hqBase()}/admin/login`);
}
