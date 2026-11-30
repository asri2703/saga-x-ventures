"use client";

import { useActionState, useRef } from "react";
import { useFormStatus } from "react-dom";
import { KeyRound, Loader2, Mail } from "lucide-react";
import {
  keySignInAction,
  sendCodeAction,
  verifyCodeAction,
  type KeyState,
  type LoginState,
} from "@/app/apps/admin/auth-actions";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { InputOTP, InputOTPGroup, InputOTPSeparator, InputOTPSlot } from "@/components/ui/input-otp";
import { cn } from "@/lib/utils";

/**
 * The way in to the admin desk, as one card in two states: ask for the
 * address, then take the code sent to it.
 *
 * The code is six digits in six boxes rather than one text field. Boxes
 * say how many digits are expected before any are typed, a wrong count is
 * visible rather than discovered on submit, and the split of three and
 * three matches how a code is read aloud and remembered. Paste, arrow
 * keys and the phone's one-time-code autofill all still work, because
 * this is one real input behind six drawn slots, not six inputs.
 *
 * It submits itself on the sixth digit. Someone holding a phone in one
 * hand has already done the only thing the screen asks for; the button
 * stays for anyone who corrects a digit and for keyboard submission.
 */

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

/* Six slots, two gaps, a separator and the card's own padding have to fit
   inside 390px, which 44px boxes do not: the sixth lands under the card's
   edge. They grow to the comfortable size once there is room. */
const slot =
  "size-10 rounded-md border border-border bg-background text-base font-semibold shadow-xs transition-all data-[active=true]:z-10 data-[active=true]:border-ring data-[active=true]:ring-2 data-[active=true]:ring-ring/20 sm:size-11 sm:text-lg";

function Submit({ children, busy, full = true }: { children: React.ReactNode; busy: string; full?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground transition-opacity disabled:opacity-70",
        full ? "w-full" : "w-fit shrink-0",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function Quiet({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="text-sm text-link underline-offset-4 hover:underline disabled:opacity-70"
    >
      {children}
    </button>
  );
}

const START: LoginState = { step: "email", email: "", error: null, note: null };

export function AdminLoginForm() {
  const [sendState, send] = useActionState(sendCodeAction, START);
  const [codeState, verify] = useActionState(verifyCodeAction, START);
  const codeForm = useRef<HTMLFormElement>(null);
  const onCode = sendState.step === "code";
  const email = sendState.email;
  const error = codeState.error ?? sendState.error;

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="font-news text-2xl">{onCode ? "Enter your code" : "Admin sign in"}</CardTitle>
        {/* On the code step the description says only what is true of every
            code. Which address is the admin's is the one thing this screen
            must not reveal, so the sentence naming the address is the
            server's hedged note below the box, not a claim in the header. */}
        <CardDescription className="leading-6">
          {onCode
            ? "The code works once, and for ten minutes."
            : "Insights, articles, brands and API keys. We email you a six-digit code."}
        </CardDescription>
      </CardHeader>

      <CardContent>
        {!onCode ? (
          <form action={send} className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Email
              <input
                name="email"
                type="email"
                autoComplete="email"
                required
                autoFocus
                defaultValue={email}
                className={cn(field, "h-11")}
              />
            </label>
            <Submit busy="Sending">
              <Mail className="size-4" aria-hidden /> Send me a code
            </Submit>
          </form>
        ) : (
          <form ref={codeForm} action={verify} className="flex flex-col gap-4">
            <input type="hidden" name="email" value={email} />
            <div className="flex flex-col gap-2">
              <span className="text-sm font-medium">Six-digit code</span>
              <InputOTP
                name="code"
                maxLength={6}
                autoFocus
                required
                autoComplete="one-time-code"
                containerClassName="justify-start"
                onComplete={() => codeForm.current?.requestSubmit()}
              >
                <InputOTPGroup className="gap-2">
                  <InputOTPSlot index={0} className={slot} />
                  <InputOTPSlot index={1} className={slot} />
                  <InputOTPSlot index={2} className={slot} />
                </InputOTPGroup>
                <InputOTPSeparator />
                <InputOTPGroup className="gap-2">
                  <InputOTPSlot index={3} className={slot} />
                  <InputOTPSlot index={4} className={slot} />
                  <InputOTPSlot index={5} className={slot} />
                </InputOTPGroup>
              </InputOTP>
              {sendState.note ? (
                <p role="status" className="text-sm text-muted-foreground">
                  {sendState.note}
                </p>
              ) : null}
            </div>
            <Submit busy="Checking">Verify code</Submit>
          </form>
        )}

        {error ? (
          <p role="alert" className="mt-4 rounded-lg border border-down/40 bg-down-soft px-3 py-2 text-sm text-down">
            {error}
          </p>
        ) : null}
      </CardContent>

      <CardFooter className="flex-col items-stretch gap-3 border-t border-border pt-5">
        {onCode ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <form action={send}>
              <input type="hidden" name="email" value={email} />
              <Quiet>Send a new code</Quiet>
            </form>
            <form action={send}>
              <input type="hidden" name="email" value="" />
              <Quiet>Use a different address</Quiet>
            </form>
          </div>
        ) : null}
        <AdminKeyForm />
      </CardFooter>
    </Card>
  );
}

const NO_KEY: KeyState = { error: null };

/**
 * The way in when email is not arriving. A disclosure rather than a second
 * form on show: it is the fallback, and a password box beside a sign-in
 * card invites typing the wrong secret into it.
 */
export function AdminKeyForm() {
  const [state, action] = useActionState(keySignInAction, NO_KEY);
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">Use the admin key instead</summary>
      <form action={action} className="mt-3 flex flex-col gap-2">
        <p className="text-muted-foreground">
          For when email is not reaching you. The key is HQ_ADMIN_KEY from your password manager.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            name="key"
            type="password"
            autoComplete="current-password"
            aria-label="HQ admin key"
            className={cn(field, "h-11 max-w-xs")}
          />
          <Submit busy="Checking" full={false}>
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
