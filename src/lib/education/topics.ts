/**
 * Education: guides that teach one thing properly and stay true.
 *
 * This is the third content kind at HQ, beside articles (news, stale in a
 * day) and insights (the call on a market, members only). Education is free
 * and public, and its shelf life is years — which is why nothing here is
 * ordered by date.
 *
 * The topics are a list in code rather than rows in a table, on Asri's call:
 * "Basics" and "Risk" will still be the topics next year, so the freedom to
 * add one from the admin desk would be used about once a year and costs a
 * table and a screen to build. Adding a topic is a small edit to TOPICS.
 */

export type Topic = {
  slug: string;
  /** English, for the desk, the brand API and the English site. */
  name: string;
  /** Malay, because the readers are Malaysian and this section's job is being understood. */
  name_ms: string;
  /** One line under the topic heading on /learn. */
  blurb: string;
  blurb_ms: string;
};

/**
 * The topics, in teaching order — not alphabetical, and not by how much is
 * written in each. The first topic is where somebody who knows nothing
 * starts, and /learn marks its first guide as the place to begin.
 */
export const TOPICS: Topic[] = [
  {
    slug: "basics",
    name: "Start with the basics",
    name_ms: "Mula dengan asas",
    blurb: "The words and numbers everything else assumes you already know.",
    blurb_ms: "Istilah dan angka yang semua perkara lain anggap anda sudah tahu.",
  },
  {
    slug: "risk",
    name: "Risk and position size",
    name_ms: "Risiko dan saiz posisi",
    blurb: "How much to put on a trade, and why that question comes before any other.",
    blurb_ms: "Berapa besar satu posisi, dan mengapa soalan itu datang sebelum yang lain.",
  },
  {
    slug: "gold",
    name: "Reading gold",
    name_ms: "Membaca pasaran emas",
    blurb: "What moves the gold price, and which releases are worth your attention.",
    blurb_ms: "Apa yang menggerakkan harga emas, dan data mana yang berbaloi diberi perhatian.",
  },
  {
    slug: "copytrade",
    name: "Copytrade and managed accounts",
    name_ms: "Copytrade dan akaun terurus",
    blurb: "What you are actually buying, and what you are agreeing to carry.",
    blurb_ms: "Apa sebenarnya yang anda beli, dan risiko apa yang anda setuju pikul.",
  },
  {
    slug: "platform",
    name: "Using the platform",
    name_ms: "Menggunakan platform",
    blurb: "MT5, orders and the buttons people get wrong the first time.",
    blurb_ms: "MT5, jenis order, dan butang yang orang silap pada kali pertama.",
  },
];

const BY_SLUG = new Map(TOPICS.map((t) => [t.slug, t]));

export function topicBySlug(slug: string): Topic | undefined {
  return BY_SLUG.get(slug);
}

export function isTopic(value: string): boolean {
  return BY_SLUG.has(value);
}

export type EducationBody = { dek: string; sections: { heading: string; text: string }[] };

export type MsStatus = "pending" | "ready" | "stale" | "failed";

export type Guide = {
  id: string;
  slug: string;
  topic: string;
  sort_order: number;
  title: string;
  body: EducationBody;
  /** Asri's rough points behind the guide. Never published. */
  notes: string | null;
  image_url: string | null;
  image_prompt: string | null;
  image_alt: string | null;
  image_model: string | null;
  image_source: string | null;
  image_credit: string | null;
  image_link: string | null;
  title_ms: string | null;
  body_ms: EducationBody | null;
  image_alt_ms: string | null;
  ms_status: MsStatus | null;
  ms_updated_at: string | null;
  status: "draft" | "published";
  created_at: string;
  updated_at: string;
  published_at: string | null;
};

type Orderable = Pick<Guide, "topic" | "sort_order" | "created_at">;

/**
 * Guides grouped into their topics, in TOPICS order.
 *
 * This function is the learning section. A flat list sorted by date is a
 * blog; a reader who wants to learn needs to see the shape of the subject
 * and where to start in it.
 *
 * A topic with nothing published in it is left out rather than shown empty,
 * because an empty heading promises something that is not there. A guide
 * whose topic is no longer in TOPICS is dropped for the same reason: it has
 * no place in the structure, and showing it loose under no heading would
 * undo the structure for every other guide.
 */
export function byTopic<T extends Orderable>(guides: T[]): { topic: Topic; guides: T[] }[] {
  return TOPICS.map((topic) => ({
    topic,
    guides: guides
      .filter((g) => g.topic === topic.slug)
      // sort_order is Asri's teaching order. created_at only breaks a tie,
      // oldest first, so two guides he gave the same position read in the
      // order he wrote them rather than in reverse.
      .sort((a, b) => a.sort_order - b.sort_order || a.created_at.localeCompare(b.created_at)),
  })).filter((group) => group.guides.length > 0);
}

/**
 * A URL for a guide, from its title.
 *
 * Capped at the 90 characters the published-by-slug lookup validates, so a
 * long title cannot produce a slug the route will refuse to read back. An
 * empty result is returned as empty rather than as a bare dash: the desk
 * asks Asri to type a slug instead of saving a URL that says nothing.
 */
export function slugify(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}
