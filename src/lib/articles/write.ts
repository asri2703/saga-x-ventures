import type { ArticleBody } from "./types";

/**
 * Writes a members' article in Malay from one wire story: our brief, every
 * outlet's headline, the instrument moves the screen named and the releases
 * coming up. Sonnet also writes the illustration's prompt, in English, so
 * the picture matches the piece. Facts come only from what it is given.
 */

export const ARTICLE_MODEL = "claude-sonnet-5-5";

export const ARTICLE_HEADINGS = ["Apa yang berlaku", "Kenapa ia penting", "Kesan kepada emas dan matawang", "Apa perlu diperhati"] as const;

export type StoryInput = {
  headline: string;
  publishedAt: string;
  impact: string;
  brief: { title: string; what_happened: string; why_it_matters: string; gold_impact: string; what_to_watch: string } | null;
  summary: string | null;
  /** Every outlet that carried it: "Al Jazeera: Israeli strike on ...". */
  sources: string[];
  /** The screen's moves, e.g. "XAUUSD up, USDJPY down". */
  moves: string;
  /** Releases in the next week, e.g. "Jobs report (NFP), Fri 4 Dec, 21:30 MYT". */
  upcoming: string[];
};

export const ARTICLE_PROMPT = `Anda menulis artikel berita pasaran untuk ahli Mastery Signal, pedagang emas (XAUUSD) dan matawang utama di Malaysia. Tulis dalam Bahasa Melayu yang jelas dan semula jadi. Kekalkan istilah pasaran dalam bahasa Inggeris: Fed, NFP, CPI, yield, safe-haven, dan nama pair seperti XAUUSD atau USDJPY.

Anda diberi BAHAN tentang satu berita: ringkasan kami, tajuk dari setiap media yang melaporkannya, pergerakan instrumen yang dijangka, dan data ekonomi yang akan keluar minggu ini.

Tulis satu artikel dengan bahagian ini, mengikut susunan dan tajuk ini tepat:
1. "Apa yang berlaku"
2. "Kenapa ia penting"
3. "Kesan kepada emas dan matawang"
4. "Apa perlu diperhati"

Peraturan:
- Gunakan fakta dari BAHAN sahaja. Jangan reka nombor, harga, petikan, nama atau peristiwa. Jika BAHAN tidak menyebutnya, jangan tulis.
- Sebut sumber berita mengikut nama media, contohnya "menurut Al Jazeera".
- Terangkan mekanisme (risiko, kadar faedah, dolar, minyak, permintaan safe-haven). Bukan ramalan pasti.
- Tiada arahan dagangan: tiada beli, jual, entry, stop loss atau target.
- Setiap bahagian dua hingga empat ayat. Satu idea satu ayat. Ayat aktif.
- Jangan guna tanda sempang panjang (em dash), emoji, atau ayat pembuka dan penutup yang kosong.

Untuk gambar, tulis image_prompt dalam bahasa Inggeris: satu ilustrasi editorial simbolik tentang tema berita. Gunakan objek dan tempat secara simbolik (contoh: kapal tangki di laut, jongkong emas, bangunan bank pusat, garis carta). Tiada wajah atau orang yang boleh dikenali, tiada tokoh sebenar, tiada logo, tiada teks atau nombor dalam gambar, tiada adegan keganasan atau mangsa. image_alt ialah penerangan gambar itu dalam Bahasa Melayu, satu ayat.

Balas dengan JSON sahaja:
{"title": "tajuk di bawah 90 aksara", "dek": "dua ayat ringkasan", "sections": [{"heading": "...", "text": "..."}], "image_prompt": "...", "image_alt": "..."}`;

export function articleMessage(s: StoryInput): string {
  const lines = [
    "BAHAN:",
    `Tajuk asal: ${s.headline}`,
    `Diterbitkan: ${s.publishedAt}`,
    `Impak: ${s.impact}`,
  ];
  if (s.brief) {
    lines.push(
      `Ringkasan kami (Inggeris): ${s.brief.title}`,
      `Apa berlaku: ${s.brief.what_happened}`,
      `Kenapa penting: ${s.brief.why_it_matters}`,
      `Kesan emas: ${s.brief.gold_impact}`,
      `Perlu diperhati: ${s.brief.what_to_watch}`,
    );
  } else if (s.summary) {
    lines.push(`Ringkasan: ${s.summary}`);
  }
  lines.push("", "Media yang melaporkan:", ...(s.sources.length ? s.sources.map((x) => `- ${x}`) : ["- (tiada)"]));
  lines.push("", `Pergerakan dijangka: ${s.moves || "tiada"}`);
  lines.push("", "Data ekonomi minggu ini:", ...(s.upcoming.length ? s.upcoming.map((x) => `- ${x}`) : ["- (tiada)"]));
  return lines.join("\n");
}

export type ParsedArticle = { title: string; body: ArticleBody; imagePrompt: string; imageAlt: string } | null;

/** Reads the model's answer; null unless it is a whole article with all four sections and a picture prompt. */
export function parseArticleReply(text: string): ParsedArticle {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
  const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const title = str(raw.title, 140);
  const dek = str(raw.dek, 600);
  const imagePrompt = str(raw.image_prompt, 1200);
  const imageAlt = str(raw.image_alt, 300);
  if (!title || !dek || !imagePrompt || !Array.isArray(raw.sections)) return null;
  const sections = (raw.sections as Record<string, unknown>[])
    .map((s) => ({ heading: str(s?.heading, 80), text: str(s?.text, 2000) }))
    .filter((s) => s.heading && s.text);
  const headings = new Set(sections.map((s) => s.heading));
  if (!ARTICLE_HEADINGS.every((h) => headings.has(h))) return null;
  return { title, body: { dek, sections }, imagePrompt, imageAlt: imageAlt || title };
}

export async function writeArticle(story: StoryInput, apiKey: string, model = ARTICLE_MODEL): Promise<ParsedArticle> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({
      model,
      max_tokens: 2500,
      system: [{ type: "text", text: ARTICLE_PROMPT, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: articleMessage(story) }],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!r.ok) throw new Error(`Anthropic answered ${r.status}`);
  const body = (await r.json()) as { content?: { type: string; text?: string }[] };
  const text = (body.content ?? [])
    .filter((c) => c.type === "text" && typeof c.text === "string")
    .map((c) => c.text as string)
    .join("");
  return parseArticleReply(text);
}
