import { hasMalay } from "@/lib/brands/present";
import type { EducationBody, Guide } from "./topics";

/**
 * A guide as the Saga X site shows it.
 *
 * Malay once the Malay version is ready, English until then. `hasMalay`
 * decides, which is the same rule the brand API uses, so a guide cannot
 * read as Malay here and English there.
 *
 * There is no language argument on purpose. A control would mean a URL
 * parameter, a parameter would make both /learn pages render on every
 * request, and a free teaching section that is identical for every visitor
 * has nothing to gain by that. The language a reader gets is a property of
 * the guide, not of the request.
 */
export function readable(g: Guide): { lang: "ms" | "en"; title: string; body: EducationBody; alt: string } {
  const ms = hasMalay(g);
  return {
    lang: ms ? "ms" : "en",
    title: ms && g.title_ms ? g.title_ms : g.title,
    body: ms && g.body_ms ? g.body_ms : g.body,
    alt: (ms ? g.image_alt_ms : null) ?? g.image_alt ?? "",
  };
}
