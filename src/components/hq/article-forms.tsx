"use client";

import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import { ImageIcon, Loader2, PenLine } from "lucide-react";
import {
  draftAction,
  redrawAction,
  saveArticleAction,
  type ArticleState,
} from "@/app/apps/articles/actions";
import { ARTICLE_CATEGORIES, type ArticleBody } from "@/lib/articles/types";
import { cn } from "@/lib/utils";

const START: ArticleState = { error: null };

const field =
  "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/20";

function Submit({ children, busy, quiet = false }: { children: React.ReactNode; busy: React.ReactNode; quiet?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-opacity disabled:opacity-70",
        quiet ? "border border-border bg-card text-foreground" : "bg-primary text-primary-foreground",
      )}
    >
      {pending ? <Loader2 className="size-4 animate-spin" aria-hidden /> : null}
      {pending ? busy : children}
    </button>
  );
}

function Message({ state }: { state: ArticleState }) {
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

/** One button per wire story: writes the article and draws its picture, then opens the draft. */
export function WriteFromStory({ storyId }: { storyId: string }) {
  const [state, action] = useActionState(draftAction, START);
  return (
    <form action={action} className="flex flex-col items-end gap-1">
      <input type="hidden" name="story" value={storyId} />
      <Submit busy="Writing, about a minute" quiet>
        <PenLine className="size-4" aria-hidden /> Write article
      </Submit>
      <Message state={state} />
    </form>
  );
}

export function ArticleEditForm({
  id,
  title,
  category,
  body,
  imageAlt,
}: {
  id: string;
  title: string;
  category: string;
  body: ArticleBody;
  imageAlt: string;
}) {
  const [state, action] = useActionState(saveArticleAction, START);
  return (
    <form action={action} className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Title
          <input name="title" defaultValue={title} maxLength={140} className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Category
          <select name="category" defaultValue={category} className={field}>
            {Object.entries(ARTICLE_CATEGORIES).map(([slug, label]) => (
              <option key={slug} value={slug}>
                {label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Summary
        <textarea name="dek" defaultValue={body.dek} rows={2} maxLength={600} className={field} />
      </label>
      {body.sections.map((s, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <input name={`heading_${i}`} defaultValue={s.heading} maxLength={80} aria-label={`Section ${i + 1} heading`} className={cn(field, "font-semibold")} />
          <textarea name={`text_${i}`} defaultValue={s.text} rows={4} maxLength={2000} aria-label={`Section ${i + 1} text`} className={field} />
        </div>
      ))}
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Picture description (alt text)
        <input name="image_alt" defaultValue={imageAlt} maxLength={300} className={field} />
      </label>
      <div className="flex items-center gap-3">
        <Submit busy="Saving">Save changes</Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

export function RedrawForm({ id, prompt }: { id: string; prompt: string }) {
  const [state, action] = useActionState(redrawAction, START);
  return (
    <form action={action} className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5">
      <input type="hidden" name="id" value={id} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        What the picture shows
        <textarea name="prompt" defaultValue={prompt} rows={3} maxLength={1200} className={field} />
      </label>
      <p className="text-xs text-muted-foreground">
        The house style is added for you: navy and gold editorial illustration, no people, logos or text.
      </p>
      <div className="flex items-center gap-3">
        <Submit busy="Drawing, about 20 seconds" quiet>
          <ImageIcon className="size-4" aria-hidden /> Draw a new picture
        </Submit>
        <Message state={state} />
      </div>
    </form>
  );
}
