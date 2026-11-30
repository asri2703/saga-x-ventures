"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, Loader2, Mail } from "lucide-react";
import {
  keySignInAction,
  sendCodeAction,
  verifyCodeAction,
  type KeyState,
  type LoginState,
} from "@/app/apps/admin/auth-actions";
import { cn } from "@/lib/utils";

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

function Submit({ children, busy, quiet = false }: { children: React.ReactNode; busy: string; quiet?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        quiet ? "border border-border bg-card" : "bg-primary text-primary-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

const START: LoginState = { step: "email", email: "", error: null, note: null };

export function AdminLoginForm() {
  const [sendState, send] = useActionState(sendCodeAction, START);
  const [codeState, verify] = useActionState(verifyCodeAction, START);
  const onCode = sendState.step === "code";
  const email = sendState.email;
  const error = codeState.error ?? sendState.error;

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-5">
      {!onCode ? (
        <form action={send} className="flex flex-col gap-3">
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Email
            <input name="email" type="email" autoComplete="email" required defaultValue={email} className={field} />
          </label>
          <Submit busy="Sending">
            <Mail className="size-4" aria-hidden /> Send me a code
          </Submit>
        </form>
      ) : (
        <form action={verify} className="flex flex-col gap-3">
          <input type="hidden" name="email" value={email} />
          {sendState.note ? (
            <p role="status" className="text-sm text-muted-foreground">
              {sendState.note}
            </p>
          ) : null}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Six-digit code
            <input
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              className={cn(field, "max-w-40 font-mono text-lg tracking-[0.3em]")}
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Submit busy="Checking">Sign in</Submit>
          </div>
        </form>
      )}
      {onCode ? (
        <form action={send}>
          <input type="hidden" name="email" value={email} />
          <button type="submit" className="text-sm text-link underline-offset-4 hover:underline">
            Send a new code
          </button>
        </form>
      ) : null}
      {error ? (
        <p role="alert" className="text-sm text-down">
          {error}
        </p>
      ) : null}
    </div>
  );
}

const NO_KEY: KeyState = { error: null };

export function AdminKeyForm() {
  const [state, action] = useActionState(keySignInAction, NO_KEY);
  return (
    <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
      <summary className="cursor-pointer font-medium text-muted-foreground">Use the admin key instead</summary>
      <form action={action} className="mt-3 flex flex-col gap-2">
        <p className="text-muted-foreground">For when email is not reaching you. The key is HQ_ADMIN_KEY from your password manager.</p>
        <div className="flex flex-wrap gap-2">
          <input name="key" type="password" autoComplete="current-password" aria-label="HQ admin key" className={cn(field, "max-w-xs")} />
          <Submit busy="Checking" quiet>
            <KeyRound className="size-4" aria-hidden /> Sign in
          </Submit>
        </div>
        {state.error ? (
          <p role="alert" className="text-down">
            {state.error}
          </p>
        ) : null}
      </form>
    </details>
  );
}
