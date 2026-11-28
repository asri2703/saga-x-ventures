"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Copy, KeyRound, Loader2 } from "lucide-react";
import {
  createBrandAction,
  createKeyAction,
  saveBrandAction,
  type BrandState,
  type KeyState,
} from "@/app/apps/admin/(desk)/brands/actions";
import { FEATURE_NAMES, FEATURES, LANG_NAMES, LANGS, type Brand } from "@/lib/brands/types";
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
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        quiet ? "border border-border bg-card" : "bg-primary text-primary-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function Message({ state }: { state: BrandState }) {
  if (state.error) {
    return (
      <p role="alert" className="text-sm text-down">
        {state.error}
      </p>
    );
  }
  return state.note ? (
    <p role="status" className="text-sm text-up">
      {state.note}
    </p>
  ) : null;
}

const START: BrandState = { error: null };

function Fields({ brand }: { brand?: Brand }) {
  const langs = brand?.languages ?? ["en", "ms"];
  const feats = brand?.features ?? ["articles", "insights"];
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Brand name
          <input name="name" required maxLength={80} defaultValue={brand?.name ?? ""} className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Website (optional)
          <input name="website" maxLength={200} defaultValue={brand?.website ?? ""} placeholder="https://" className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Contact email (optional)
          <input name="contact_email" type="email" maxLength={200} defaultValue={brand?.contact_email ?? ""} className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Access ends on (optional)
          <input name="expires_on" type="date" defaultValue={brand?.expires_on ?? ""} className={field} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">Languages</legend>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {LANGS.map((l) => (
            <label key={l} className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="languages" value={l} defaultChecked={langs.includes(l)} className="size-4 accent-primary" />
              {LANG_NAMES[l]}
            </label>
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">What it can read</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {FEATURES.map((f) => (
            <label key={f} className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" name="features" value={f} defaultChecked={feats.includes(f)} className="size-4 accent-primary" />
              {FEATURE_NAMES[f]}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Calls a minute
          <input
            name="rate_per_minute"
            type="number"
            min={1}
            max={6000}
            defaultValue={brand?.rate_per_minute ?? 60}
            className={field}
          />
        </label>
        <label className="inline-flex items-center gap-2 self-end pb-2 text-sm font-medium">
          <input type="checkbox" name="active" defaultChecked={brand?.active ?? true} className="size-4 accent-primary" />
          Access on
        </label>
      </div>

      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Notes (only you see these)
        <textarea name="notes" rows={2} maxLength={2000} defaultValue={brand?.notes ?? ""} className={field} />
      </label>
    </>
  );
}

export function NewBrandForm() {
  const [state, action] = useActionState(createBrandAction, START);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <Fields />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Adding">Add brand</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function EditBrandForm({ brand }: { brand: Brand }) {
  const [state, action] = useActionState(saveBrandAction, START);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <input type="hidden" name="id" value={brand.id} />
      <Fields brand={brand} />
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Saving">Save changes</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

const NO_KEY: KeyState = { error: null };

/** Makes a key and shows it once, with a copy button. */
export function NewKeyForm({ brandId }: { brandId: string }) {
  const [state, action] = useActionState(createKeyAction, NO_KEY);
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-3">
      <form action={action} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <input type="hidden" name="brand_id" value={brandId} />
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
          Label (optional)
          <input name="label" maxLength={60} placeholder="e.g. production server" className={field} />
        </label>
        <Submit busy="Making" quiet>
          <KeyRound className="size-4" aria-hidden /> New API key
        </Submit>
      </form>
      {state.error ? (
        <p role="alert" className="text-sm text-down">
          {state.error}
        </p>
      ) : null}
      {state.key ? (
        <div className="flex flex-col gap-2 rounded-lg border border-highlight-border bg-highlight p-3 text-highlight-foreground">
          <p className="text-sm font-semibold">Copy this key now. It is shown only once.</p>
          <div className="flex min-w-0 items-center gap-2">
            <code className="min-w-0 flex-1 overflow-x-auto rounded bg-background px-2 py-1.5 font-mono text-xs text-foreground">
              {state.key}
            </code>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(state.key ?? "").then(() => setCopied(true));
              }}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-sm font-medium text-foreground"
            >
              {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
          <p className="text-xs">Send it to the brand privately. It goes on their server only, never in a website or an app.</p>
        </div>
      ) : null}
    </div>
  );
}
