import { FEATURES, LANGS, type Brand } from "./types";
import type { BrandInput } from "./store";

/**
 * Reads the brand form. Pure, so the rules are tested: a name, at least one
 * language and one feature, a sensible rate, a real date or none.
 */

type Getter = { get(name: string): FormDataEntryValue | null; getAll(name: string): FormDataEntryValue[] };

const text = (f: Getter, name: string) => {
  const v = f.get(name);
  return typeof v === "string" ? v.trim() : "";
};

export function parseBrandForm(f: Getter): { ok: true; input: BrandInput } | { ok: false; error: string } {
  const name = text(f, "name").slice(0, 80);
  if (!name) return { ok: false, error: "Give the brand a name." };
  const languages = LANGS.filter((l) => f.getAll("languages").includes(l));
  if (languages.length === 0) return { ok: false, error: "Tick at least one language." };
  const features = FEATURES.filter((x) => f.getAll("features").includes(x));
  if (features.length === 0) return { ok: false, error: "Tick at least one feed." };
  const expires = text(f, "expires_on");
  if (expires && !/^\d{4}-\d{2}-\d{2}$/.test(expires)) return { ok: false, error: "Access end date must be a date." };
  const rate = Number.parseInt(text(f, "rate_per_minute") || "60", 10);
  if (!Number.isFinite(rate) || rate < 1 || rate > 6000) return { ok: false, error: "Calls a minute must be between 1 and 6000." };
  const email = text(f, "contact_email").slice(0, 200);
  if (email && !email.includes("@")) return { ok: false, error: "Contact email does not look right." };
  const website = text(f, "website").slice(0, 200);
  return {
    ok: true,
    input: {
      name,
      contact_email: email || null,
      website: website || null,
      languages,
      features,
      active: f.get("active") === "on",
      expires_on: expires || null,
      rate_per_minute: rate,
      notes: text(f, "notes").slice(0, 2000) || null,
    } satisfies Omit<Brand, "id" | "slug" | "created_at" | "updated_at">,
  };
}
