"use client";

import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Image from "next/image";
import { Check, ImageIcon, Loader2, Search, Sparkles, Upload } from "lucide-react";
import {
  drawPictureAction,
  removePictureAction,
  searchPhotosAction,
  uploadPictureAction,
  pickPhotoAction,
  type PictureState,
  type SearchState,
} from "@/app/apps/admin/picture-actions";
import { MAX_UPLOAD_BYTES, pictureCaption, type PictureKind } from "@/lib/pictures/rules";
import { cn } from "@/lib/utils";

const START: PictureState = { error: null };
const NO_SEARCH: SearchState = { error: null, query: "", photos: [] };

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

function Message({ state }: { state: PictureState }) {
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

function Target({ kind, id }: { kind: PictureKind; id: string }) {
  return (
    <>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
    </>
  );
}

function DrawTab({ kind, id, prompt }: { kind: PictureKind; id: string; prompt: string }) {
  const [state, action] = useActionState(drawPictureAction, START);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Target kind={kind} id={id} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        What the picture shows
        <textarea name="prompt" defaultValue={prompt} rows={3} maxLength={1200} className={field} />
      </label>
      <p className="text-xs text-muted-foreground">
        Added for you: a photorealistic 3D look in navy and gold, with no people, logos or text. It is labelled AI illustration.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Drawing, about 20 seconds">
          <Sparkles className="size-4" aria-hidden /> Draw a new picture
        </Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

function UploadTab({ kind, id }: { kind: PictureKind; id: string }) {
  const [state, action] = useActionState(uploadPictureAction, START);
  const [tooBig, setTooBig] = useState(false);
  return (
    <form
      action={action}
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        if (tooBig) e.preventDefault();
      }}
    >
      <Target kind={kind} id={id} />
      <label className="flex flex-col gap-1.5 text-sm font-medium">
        Photo (JPG, PNG or WebP, up to 4 MB)
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          required
          className={cn(field, "file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-2.5 file:py-1 file:text-sm file:font-medium")}
          onChange={(e) => setTooBig((e.currentTarget.files?.[0]?.size ?? 0) > MAX_UPLOAD_BYTES)}
        />
      </label>
      {tooBig ? (
        <p role="alert" className="text-sm text-down">
          That photo is over 4 MB. Save a smaller copy and choose it again.
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Credit (optional)
          <input name="credit" maxLength={120} placeholder="Who took it, if not you" className={field} />
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Description (alt text)
          <input name="alt" maxLength={300} placeholder="What the photo shows" className={field} />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">Use only photos you took or have the right to publish.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Submit busy="Uploading">
          <Upload className="size-4" aria-hidden /> Upload photo
        </Submit>
        <Message state={state} />
      </div>
    </form>
  );
}

function PhotoChoice({ kind, id, photo }: { kind: PictureKind; id: string; photo: SearchState["photos"][number] }) {
  const [state, action] = useActionState(pickPhotoAction, START);
  return (
    <form action={action} className="flex min-w-0 flex-col gap-1.5">
      <Target kind={kind} id={id} />
      <input type="hidden" name="url" value={photo.url} />
      <input type="hidden" name="credit" value={photo.credit} />
      <input type="hidden" name="link" value={photo.link} />
      <input type="hidden" name="source" value={photo.source} />
      <input type="hidden" name="download" value={photo.downloadLocation ?? ""} />
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-muted">
        <Image src={photo.thumb} alt="" fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover" />
      </div>
      <p className="truncate text-xs text-muted-foreground" title={pictureCaption(photo.source, photo.credit) ?? ""}>
        {pictureCaption(photo.source, photo.credit)}
      </p>
      <Submit busy="Setting" quiet>
        {state.note ? <Check className="size-4" aria-hidden /> : null}
        Use this photo
      </Submit>
      {state.error ? (
        <p role="alert" className="text-xs text-down">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}

function LibraryTab({ kind, id, query }: { kind: PictureKind; id: string; query: string }) {
  const [state, action] = useActionState(searchPhotosAction, NO_SEARCH);
  return (
    <div className="flex flex-col gap-4">
      <form action={action} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <label className="flex min-w-0 flex-1 flex-col gap-1.5 text-sm font-medium">
          Search free photo libraries
          <input name="query" defaultValue={state.query || query} maxLength={100} placeholder="e.g. container port at dusk" className={field} />
        </label>
        <Submit busy="Searching" quiet>
          <Search className="size-4" aria-hidden /> Search
        </Submit>
      </form>
      <p className="text-xs text-muted-foreground">
        From Unsplash, Pexels and Wikimedia Commons, free for commercial use. The photographer is credited under the picture, as
        their terms ask.
      </p>
      {state.error ? (
        <p role="alert" className="text-sm text-down">
          {state.error}
        </p>
      ) : null}
      {state.photos.length ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {state.photos.map((p) => (
            <PhotoChoice key={p.url} kind={kind} id={id} photo={p} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

const TABS = [
  { key: "draw", label: "Draw with AI", icon: Sparkles },
  { key: "upload", label: "Upload", icon: Upload },
  { key: "library", label: "Photo library", icon: ImageIcon },
] as const;

/**
 * Where an article's or insight's picture comes from: drawn by AI, uploaded
 * by Asri, or picked from a free photo library.
 */
export function PicturePanel({
  kind,
  id,
  prompt,
  query,
  hasPicture,
}: {
  kind: PictureKind;
  id: string;
  prompt: string;
  query: string;
  hasPicture: boolean;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("draw");
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5">
      <div role="tablist" aria-label="Picture source" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={cn(
              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
              tab === t.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            <t.icon className="size-4" aria-hidden />
            {t.label}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        {tab === "draw" ? <DrawTab kind={kind} id={id} prompt={prompt} /> : null}
        {tab === "upload" ? <UploadTab kind={kind} id={id} /> : null}
        {tab === "library" ? <LibraryTab kind={kind} id={id} query={query} /> : null}
      </div>
      {hasPicture ? (
        <form action={removePictureAction} className="border-t border-border pt-3">
          <Target kind={kind} id={id} />
          <button type="submit" className="text-sm text-muted-foreground underline-offset-4 hover:text-down hover:underline">
            Remove the picture
          </button>
        </form>
      ) : null}
    </div>
  );
}

/** The picture as readers see it, with its credit line. */
export function PictureFigure({
  url,
  alt,
  source,
  credit,
  link,
}: {
  url: string | null;
  alt: string | null;
  source: string | null;
  credit: string | null;
  link: string | null;
}) {
  const caption = pictureCaption(source, credit);
  if (!url) {
    return (
      <div className="flex aspect-[16/9] w-full flex-col items-center justify-center gap-2 rounded-2xl bg-muted text-sm text-muted-foreground">
        <ImageIcon className="size-6" aria-hidden /> No picture yet. Add one below.
      </div>
    );
  }
  return (
    <figure className="flex flex-col gap-1.5">
      <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl bg-muted">
        <Image src={url} alt={alt ?? ""} fill priority sizes="(min-width: 768px) 768px, 100vw" className="object-cover" />
      </div>
      {caption ? (
        <figcaption className="text-xs text-muted-foreground">
          {link ? (
            <a href={link} target="_blank" rel="noopener noreferrer" className="underline-offset-4 hover:underline">
              {caption}
            </a>
          ) : (
            caption
          )}
        </figcaption>
      ) : null}
    </figure>
  );
}
