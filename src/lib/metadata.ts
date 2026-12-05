import type { Metadata } from "next";
import { site } from "@/lib/site";

/**
 * One page's metadata, including the parts a share card reads.
 *
 * Next inherits `openGraph` wholesale: a page that sets only `title` and
 * `description` keeps the layout's og:title and og:description, so every
 * page on this site was being shared as the homepage — the PAMM link posted
 * to WhatsApp read "Saga X — Signals, automation and one-to-one coaching".
 * The page titles were right and the share cards were all the same.
 *
 * So the three go together or they drift: the title, the description, and
 * the canonical path. Pages call this instead of writing the block out,
 * which is also what stops the next page from forgetting one of them.
 *
 * The image is not set here. `opengraph-image.png` in app/ applies to every
 * route that does not override it, which is what we want: one card for the
 * brand, and a page only needs its own when it has a picture of its own.
 */
export function pageMetadata({
  title,
  description,
  path,
}: {
  title: string;
  description: string;
  /** Absolute path from the site root, e.g. "/pamm". */
  path: string;
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    /* The brand rides along, because a share card has no breadcrumb: on
       WhatsApp a bare "PAMM" is a word and a domain. The page's own <title>
       gets the same shape from the template in layout.tsx. */
    openGraph: { title: `${title} | ${site.name}`, description, url: path },
    twitter: { title: `${title} | ${site.name}`, description },
  };
}
