import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { ARTICLE_CATEGORIES, type Article } from "@/lib/articles/types";
import { storeFile } from "@/lib/pictures/store";
import { RISK_LINE } from "./buffer";

/**
 * The picture an article goes out with on social: a 1080x1350 card that says
 * what the article is about at a glance. Asri found the plain XAUUSD card did
 * not describe the article (18 Dec 2026), so the card carries a short title,
 * one key fact, what it means for gold (an arrow and a few words), what to
 * watch, the date, the site and the risk line.
 *
 * When the article's own picture is a real, freely licensed photo (see
 * pictures/official.ts), the photo fills the card behind a dark shade, with
 * its credit at the foot. Otherwise the card is navy, like HQ's own cards.
 * Nothing is drawn by AI and nothing is copied.
 */

export const CARD_W = 1080;
export const CARD_H = 1350;

const NAVY = "#0b2545";
const NAVY_2 = "#12335f";
const GOLD = "#d4a537";
const INK = "#f2f5fa";
const MUTED = "#a9b8cf";
const UP = "#2fb47c";
const DOWN = "#e0525f";
const FLAT = "#a9b8cf";

export type Gold = "up" | "down" | "flat";

export type CardText = {
  title: string;
  fact: string;
  gold: Gold;
  goldWord: string;
  drivers: string[];
  watch: string;
};

const KL = "Asia/Kuala_Lumpur";
const dayOf = (d: Date) => d.toLocaleDateString("en-GB", { timeZone: KL, day: "numeric", month: "short", year: "numeric" });

/** Cut at a word, with an ellipsis, so nothing runs off the card. Pure. */
export function clip(text: string, max: number): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  if ([...t].length <= max) return t;
  const cut = [...t].slice(0, max - 1).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.-]+$/, "")}…`;
}

function firstSentence(text: string): string {
  const t = (text ?? "").replace(/\s+/g, " ").trim();
  return t.split(/(?<=[.?])\s+(?=["'A-Z])/)[0] ?? "";
}

function section(a: Pick<Article, "body">, heading: string): string {
  return a.body.sections.find((s) => s.heading === heading)?.text ?? "";
}

/** Gold's direction from the first sentence of the gold section. Pure. */
export function goldFrom(text: string): Gold {
  const s = firstSentence(text).toLowerCase();
  // Words about gold itself, not "rise" or "fall", which often describe
  // yields or the dollar in the same sentence.
  const up = /\b(support|supports|supported|lift|lifts|bid|safe-haven demand|tailwind)\b/.test(s);
  const down = /\b(pressure|pressures|weigh|weighs|headwind|cap|caps)\b/.test(s);
  if (up && !down) return "up";
  if (down && !up) return "down";
  return "flat";
}

const GOLD_WORD: Record<Gold, string> = { up: "Support for gold", down: "Pressure on gold", flat: "Mixed for gold" };

/**
 * The card's words straight from the article, with no model involved: the
 * fallback when the short summary below cannot be had. Pure.
 */
export function cardTextFrom(a: Pick<Article, "title" | "body">, storyGold: Gold | null = null): CardText {
  const happened = section(a, "What happened").replace(/^according to [^,]+,\s*/i, "");
  const fact = firstSentence(happened) || firstSentence(a.body.dek);
  const goldText = section(a, "What it means for gold and FX");
  const gold = storyGold ?? goldFrom(goldText);
  const watch = firstSentence(section(a, "What to watch")).replace(/^watch (for|out for)\s+/i, "");
  return {
    title: clip(a.title, 90),
    fact: clip(fact.charAt(0).toUpperCase() + fact.slice(1), 150),
    gold,
    goldWord: GOLD_WORD[gold],
    drivers: [],
    watch: clip(watch.charAt(0).toUpperCase() + watch.slice(1), 120),
  };
}

const CARD_PROMPT = `You turn a markets article into the words for a social media card. Use only facts in the article. Reply with JSON only:
{"title": "...", "fact": "...", "gold": "up|down|flat", "gold_word": "...", "drivers": ["...", "..."], "watch": "..."}
- title: the article's point in at most 60 characters, plain English, no clickbait.
- fact: the single most important fact, one sentence, at most 110 characters.
- gold: what the article says this means for gold (XAUUSD): up, down or flat.
- gold_word: two or three words on that, like "Moderate support" or "Some pressure".
- drivers: up to three short reasons from the article, each at most 22 characters, like "Safe-haven demand".
- watch: what to watch next, at most 100 characters, starting with a noun, not with "Watch".
Never name a company, a brand, a news outlet or a person behind the article. Never give trading advice or say buy or sell.`;

/** Reads the model's answer into card words; null unless every field is there. Pure. */
export function parseCardReply(text: string): CardText | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const str = (v: unknown, max: number) => (typeof v === "string" ? clip(v, max) : "");
  const gold = raw.gold === "up" || raw.gold === "down" || raw.gold === "flat" ? raw.gold : null;
  const out: CardText = {
    title: str(raw.title, 70),
    fact: str(raw.fact, 130),
    gold: gold ?? "flat",
    goldWord: str(raw.gold_word, 28),
    drivers: Array.isArray(raw.drivers) ? raw.drivers.map((d) => str(d, 26)).filter(Boolean).slice(0, 3) : [],
    watch: str(raw.watch, 115),
  };
  if (!out.title || !out.fact || !gold || !out.goldWord || !out.watch) return null;
  // The card says what the article says, never a trade call.
  if (/\b(buy|sell|long|short)\b/i.test([out.title, out.fact, out.goldWord, out.watch, ...out.drivers].join(" "))) return null;
  return out;
}

export const CARD_MODEL = "claude-haiku-5-5";

/** Card words written short by a small model, or null. Never throws. */
export async function summariseForCard(a: Pick<Article, "title" | "body">, apiKey: string | undefined): Promise<CardText | null> {
  if (!apiKey) return null;
  const article = [a.title, a.body.dek, ...a.body.sections.map((s) => `${s.heading}: ${s.text}`)].join("\n\n");
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: CARD_MODEL,
        max_tokens: 400,
        system: CARD_PROMPT,
        messages: [{ role: "user", content: article.slice(0, 8000) }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) return null;
    const body = (await r.json()) as { content?: { type: string; text?: string }[] };
    const text = (body.content ?? [])
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("");
    return parseCardReply(text);
  } catch {
    return null;
  }
}

function Arrow({ gold, size }: { gold: Gold; size: number }) {
  const w = size * 1.2;
  if (gold === "flat") {
    return (
      <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
        <rect x={0} y={size * 0.4} width={w} height={size * 0.2} fill={FLAT} />
      </svg>
    );
  }
  const points = gold === "up" ? `0,${size} ${w / 2},0 ${w},${size}` : `0,0 ${w},0 ${w / 2},${size}`;
  return (
    <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
      <polygon points={points} fill={gold === "up" ? UP : DOWN} />
    </svg>
  );
}

export type CardInput = {
  text: CardText;
  category: string;
  at: Date;
  site: string | null;
  photo: { dataUri: string; credit: string } | null;
};

/** Height of the photo band at the top of a card that has one. */
const PHOTO_H = 640;

function Card({ text, category, at, site, photo }: CardInput) {
  const colour = text.gold === "up" ? UP : text.gold === "down" ? DOWN : FLAT;
  const long = [...text.title].length > 55;
  const titleSize = photo ? (long ? 58 : 66) : long ? 64 : 76;
  return (
    <div style={{ display: "flex", position: "relative", width: "100%", height: "100%", background: NAVY, color: INK, fontFamily: "Inter" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: CARD_W,
          height: CARD_H,
          display: "flex",
          backgroundImage: photo
            ? `linear-gradient(180deg, ${NAVY} 0%, ${NAVY} 50%, #0a1c36 100%)`
            : `linear-gradient(160deg, ${NAVY_2} 0%, ${NAVY} 55%, #0a1c36 100%)`,
        }}
      />
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo.dataUri} alt="" width={CARD_W} height={PHOTO_H} style={{ position: "absolute", top: 0, left: 0, objectFit: "cover" }} />
      ) : null}
      {photo ? (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: CARD_W,
            height: PHOTO_H,
            display: "flex",
            backgroundImage: `linear-gradient(180deg, rgba(11,37,69,0.35) 0%, rgba(11,37,69,0.15) 30%, rgba(11,37,69,0.8) 72%, ${NAVY} 100%)`,
          }}
        />
      ) : null}
      <div style={{ display: "flex", flexDirection: "column", position: "relative", width: "100%", height: "100%", padding: "64px 80px 52px" }}>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <div
            style={{
              display: "flex",
              fontSize: 26,
              fontWeight: 700,
              color: GOLD,
              border: `2px solid ${GOLD}`,
              borderRadius: 40,
              padding: "8px 22px",
              letterSpacing: 1,
              background: photo ? "rgba(11,37,69,0.7)" : "transparent",
            }}
          >
            {category.toUpperCase()}
          </div>
        </div>
        <div style={photo ? { display: "flex", flexGrow: 1 } : { display: "flex", height: 70 }} />
        <div style={{ display: "flex", fontSize: titleSize, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{text.title}</div>
        <div style={{ width: 140, height: 6, background: GOLD, marginTop: 26 }} />
        <div style={{ display: "flex", fontSize: 23, fontWeight: 700, color: MUTED, marginTop: 34, letterSpacing: 1 }}>KEY FACT</div>
        <div style={{ display: "flex", fontSize: 35, lineHeight: 1.3, marginTop: 8 }}>{text.fact}</div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 34,
            padding: "26px 34px",
            borderRadius: 24,
            border: "2px solid rgba(169,184,207,0.35)",
            background: "rgba(6,16,34,0.72)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 26 }}>
            <div style={{ display: "flex", fontSize: 50, fontWeight: 700, color: GOLD }}>XAUUSD</div>
            <Arrow gold={text.gold} size={40} />
            <div style={{ display: "flex", fontSize: 38, fontWeight: 700, color: colour }}>{text.goldWord}</div>
          </div>
          {text.drivers.length > 0 ? (
            <div style={{ display: "flex", fontSize: 28, color: MUTED, marginTop: 14 }}>{text.drivers.join("  ·  ")}</div>
          ) : null}
        </div>
        {text.watch ? (
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 23, fontWeight: 700, color: MUTED, marginTop: 34, letterSpacing: 1 }}>WHAT TO WATCH</div>
            <div style={{ display: "flex", fontSize: 32, lineHeight: 1.3, marginTop: 8 }}>{text.watch}</div>
          </div>
        ) : null}
        <div style={photo ? { display: "flex", height: 40 } : { display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", height: 2, background: "rgba(169,184,207,0.35)" }} />
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 20 }}>
          <div style={{ display: "flex", fontSize: 28, color: MUTED }}>{dayOf(at)}</div>
          {site ? <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: GOLD }}>{site}</div> : null}
        </div>
        <div style={{ display: "flex", fontSize: 20, color: MUTED, marginTop: 10 }}>
          {photo ? `${RISK_LINE}  Photo: ${clip(photo.credit, 70)}` : RISK_LINE}
        </div>
      </div>
    </div>
  );
}

let fonts: Promise<{ name: string; data: Buffer; weight: 400 | 700; style: "normal" }[]> | null = null;

/** Inter, shipped with the code (SIL Open Font Licence, see fonts/OFL.txt). Empty when it cannot be read. */
function cardFonts() {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), "src/lib/social/fonts/Inter-Regular.otf")),
    readFile(join(process.cwd(), "src/lib/social/fonts/Inter-Bold.otf")),
  ])
    .then(([regular, bold]) => [
      { name: "Inter", data: regular, weight: 400 as const, style: "normal" as const },
      { name: "Inter", data: bold, weight: 700 as const, style: "normal" as const },
    ])
    .catch(() => {
      console.warn("social: Inter could not be read; the card uses the default font");
      return [];
    });
  return fonts;
}

/** The card as PNG bytes. */
export async function drawCard(input: CardInput): Promise<Uint8Array> {
  const loaded = await cardFonts();
  const res = new ImageResponse(<Card {...input} />, { width: CARD_W, height: CARD_H, ...(loaded.length ? { fonts: loaded } : {}) });
  return new Uint8Array(await res.arrayBuffer());
}

/** The site's name for the card's foot, from the link the posts carry. Pure. */
export function siteFrom(link: string | null): string | null {
  if (!link) return null;
  try {
    return new URL(link).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

const UA = "SagaXTerminal/1.0 (https://sagaxventures.com; hello@sagaxventures.com)";

/** The article's photo as a data URI, when it is a freely licensed Commons photo. Null otherwise. */
async function photoFor(a: Pick<Article, "image_url" | "image_source" | "image_credit">): Promise<CardInput["photo"]> {
  if (a.image_source !== "wikimedia" || !a.image_url?.startsWith("https://upload.wikimedia.org/")) return null;
  try {
    const r = await fetch(a.image_url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!r.ok) return null;
    const type = r.headers.get("content-type")?.split(";")[0]?.trim() ?? "";
    if (type !== "image/jpeg" && type !== "image/png") return null;
    const bytes = Buffer.from(await r.arrayBuffer());
    if (bytes.byteLength > 6_000_000) return null;
    return { dataUri: `data:${type};base64,${bytes.toString("base64")}`, credit: a.image_credit?.trim() || "Wikimedia Commons" };
  } catch {
    return null;
  }
}

/**
 * Draws and stores the social card for a published article. Returns its
 * public address, or null when it could not be made (the post then uses the
 * article's own picture). Never throws.
 */
export async function articleCard(
  a: Pick<Article, "id" | "title" | "body" | "category" | "published_at" | "image_url" | "image_source" | "image_credit">,
  opts: { link: string | null; storyGold?: Gold | null; env?: Record<string, string | undefined> } = { link: null },
): Promise<string | null> {
  try {
    const env = opts.env ?? process.env;
    const text = (await summariseForCard(a, env.ANTHROPIC_API_KEY)) ?? cardTextFrom(a, opts.storyGold ?? null);
    const photo = await photoFor(a);
    const category = ARTICLE_CATEGORIES[a.category as keyof typeof ARTICLE_CATEGORIES] ?? "Markets";
    const at = a.published_at ? new Date(a.published_at) : new Date();
    let bytes: Uint8Array;
    try {
      bytes = await drawCard({ text, category, at, site: siteFrom(opts.link), photo });
    } catch (error) {
      // A photo the renderer cannot read still leaves the plain card.
      if (!photo) throw error;
      console.warn("social: card with photo failed, drawing it plain", error instanceof Error ? error.message : "");
      bytes = await drawCard({ text, category, at, site: siteFrom(opts.link), photo: null });
    }
    return await storeFile("article", a.id, bytes, "image/png");
  } catch (error) {
    console.error("social: the article card could not be made", error instanceof Error ? error.message : JSON.stringify(error));
    return null;
  }
}
