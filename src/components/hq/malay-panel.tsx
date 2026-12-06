"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { Languages, Loader2 } from "lucide-react";
import { saveMalayAction, translateAgainAction, type MalayState } from "@/app/apps/admin/malay-actions";
import { cn } from "@/lib/utils";

const START: MalayState = { error: null };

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

function Message({ state }: { state: MalayState }) {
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

const STATUS: Record<string, { label: string; tone: string }> = {
  ready: { label: "Ready", tone: "bg-up-soft text-up" },
  stale: { label: "English edited since; check or translate again", tone: "bg-warn-soft text-warn-foreground" },
  pending: { label: "Being translated", tone: "bg-muted text-muted-foreground" },
  failed: { label: "Translation failed; try again", tone: "bg-down-soft text-down" },
};

/** The Malay version: its status, a way to make it again from the English, and an editor. */
export function MalayPanel({
  kind,
  id,
  status,
  title,
  lead,
  leadLabel,
  sections,
  alt,
}: {
  kind: "article" | "insight" | "education";
  id: string;
  status: string | null;
  title: string | null;
  lead: string | null;
  leadLabel: string;
  sections: { heading: string; text: string }[] | null;
  alt: string | null;
}) {
  const [again, translate] = useActionState(translateAgainAction, START);
  const [saved, save] = useActionState(saveMalayAction, START);
  const s = status ? STATUS[status] : null;
  const has = Boolean(title && sections?.length);

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className={cn("rounded px-2 py-0.5 text-xs font-semibold", s?.tone ?? "bg-muted text-muted-foreground")}>
          {s?.label ?? "No Malay version yet"}
        </span>
        <form action={translate} className="ml-auto">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <Submit busy="Translating, about 30 seconds" quiet>
            <Languages className="size-4" aria-hidden /> {has ? "Translate again from English" : "Make the Malay version"}
          </Submit>
        </form>
      </div>
      <Message state={again} />
      {has ? (
        <form action={save} lang="ms" className="flex flex-col gap-4">
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="id" value={id} />
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Tajuk
            <input name="title" defaultValue={title ?? ""} maxLength={160} className={field} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            {leadLabel}
            <textarea name="lead" defaultValue={lead ?? ""} rows={3} maxLength={800} className={field} />
          </label>
          {(sections ?? []).map((sec, i) => (
            <div key={`${i}-${sec.heading}`} className="flex flex-col gap-1.5">
              <input name={`heading_${i}`} defaultValue={sec.heading} maxLength={80} aria-label={`Bahagian ${i + 1}, tajuk`} className={cn(field, "font-semibold")} />
              <textarea name={`text_${i}`} defaultValue={sec.text} rows={4} maxLength={2500} aria-label={`Bahagian ${i + 1}, teks`} className={field} />
            </div>
          ))}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Penerangan gambar (alt)
            <input name="alt" defaultValue={alt ?? ""} maxLength={300} className={field} />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <Submit busy="Menyimpan">Simpan versi Melayu</Submit>
            <Message state={saved} />
          </div>
        </form>
      ) : null}
    </div>
  );
}
