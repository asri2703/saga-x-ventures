import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { Bar } from "./chart";

/**
 * The article's picture in the style Asri chose on 19 Dec 2026: a 16:9
 * news thumbnail. A real photo of the story's subject on the right, the
 * headline in a slanted white band, one key word in a larger slanted red band,
 * a yellow pill with what it means for gold (arrow and a few words, never
 * "bullish" or "bearish"), faint XAUUSD candles from HQ's own prices when
 * there are enough, the brand at the top left and "Education, not financial
 * advice" at the foot. Nothing is drawn by AI; the photo is real and
 * credited on the picture.
 */

export const THUMB_W = 1600;
export const THUMB_H = 900;

const NAVY_DEEP = "#06102a";
const NAVY = "#0d2558";
const RED = "#d7192a";
const YELLOW = "#ffc83c";
const INK = "#0c142d";

export type ThumbGold = "up" | "down" | "flat";

export type ThumbText = {
  /** The headline, short: "US Tightens Iran Oil". */
  line1: string;
  /** One or two words, shown large: "SANCTIONS". */
  keyword: string;
  gold: ThumbGold;
  /** A few words on gold: "Gold may firm". */
  goldWords: string;
};

export type ThumbInput = {
  text: ThumbText;
  brand: string | null;
  bars: Bar[];
  photo: { dataUri: string; credit: string } | null;
};

/** Size that keeps a line on one row of the band. Pure. */
export function fitSize(text: string, max: number, min: number, room: number, perChar: number): number {
  const n = Math.max(1, [...text].length);
  return Math.max(min, Math.min(max, Math.floor(room / (n * perChar))));
}

/** Candle geometry inside a w x h box, from 15-minute closes. Pure. */
export function candles(bars: Bar[], w: number, h: number, maxCount = 40) {
  const closes = bars
    .map((b) => b.c)
    .filter((c) => Number.isFinite(c))
    .slice(-(maxCount + 1));
  if (closes.length < 13) return [];
  const opens = closes.slice(0, -1);
  const shut = closes.slice(1);
  const lo = Math.min(...closes);
  const hi = Math.max(...closes);
  const span = hi - lo || 1;
  const y = (v: number) => h - ((v - lo) / span) * h;
  const step = w / shut.length;
  return shut.map((c, i) => {
    const o = opens[i];
    return { x: i * step + step * 0.2, w: step * 0.6, top: y(Math.max(o, c)), bottom: y(Math.min(o, c)), up: c >= o };
  });
}

function Arrow({ gold, size }: { gold: ThumbGold; size: number }) {
  const w = size * 1.15;
  if (gold === "flat") {
    return (
      <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
        <rect x={0} y={size * 0.38} width={w} height={size * 0.24} fill={INK} />
      </svg>
    );
  }
  const points = gold === "up" ? `0,${size} ${w / 2},0 ${w},${size}` : `0,0 ${w},0 ${w / 2},${size}`;
  return (
    <svg width={w} height={size} viewBox={`0 0 ${w} ${size}`}>
      <polygon points={points} fill={INK} />
    </svg>
  );
}

function Band({ text, size, fill, color }: { text: string; size: number; fill: string; color: string }) {
  return (
    <div
      style={{
        display: "flex",
        transform: "skewX(-14deg)",
        background: fill,
        padding: `${Math.round(size * 0.16)}px ${Math.round(size * 0.5)}px`,
        boxShadow: "10px 12px 24px rgba(0,0,0,0.45)",
      }}
    >
      <div
        style={{
          display: "flex",
          transform: "skewX(14deg)",
          fontFamily: "InterDisplay",
          fontStyle: "italic",
          fontWeight: 900,
          fontSize: size,
          lineHeight: 1.05,
          color,
          letterSpacing: -1,
        }}
      >
        {text}
      </div>
    </div>
  );
}

function Thumb({ text, brand, bars, photo }: ThumbInput) {
  const sticks = candles(bars, 980, 170);
  const size1 = fitSize(text.line1, 84, 50, 1180, 0.56);
  const size2 = fitSize(text.keyword, 150, 70, 1100, 0.68);
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: "100%",
        height: "100%",
        backgroundImage: `radial-gradient(circle at 50% 45%, #163a86 0%, ${NAVY} 38%, ${NAVY_DEEP} 100%)`,
        fontFamily: "Inter",
        color: "#ffffff",
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photo.dataUri}
          alt=""
          width={THUMB_W}
          height={THUMB_H}
          style={{ position: "absolute", top: 0, left: 0, objectFit: "cover" }}
        />
      ) : null}
      {photo ? (
        <div
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: THUMB_W,
            height: THUMB_H,
            display: "flex",
            // The photo shows most on the right, as in Asri's example; the left stays dark for the text.
            backgroundImage: `linear-gradient(90deg, rgba(6,16,42,0.96) 0%, rgba(13,37,88,0.82) 32%, rgba(6,16,42,0.35) 68%, rgba(6,16,42,0.2) 100%)`,
          }}
        />
      ) : null}
      {sticks.length > 0 ? (
        <svg width={980} height={170} viewBox="0 0 980 170" style={{ position: "absolute", top: 70, left: 520, opacity: 0.45 }}>
          {sticks.map((s, i) => (
            <rect key={i} x={s.x} y={s.top} width={s.w} height={Math.max(3, s.bottom - s.top)} fill={s.up ? "#4aa8ff" : "#e6466e"} />
          ))}
        </svg>
      ) : null}
      <div style={{ position: "absolute", top: 0, left: 0, width: "100%", height: "100%", display: "flex", flexDirection: "column" }}>
        <div style={{ display: "flex", padding: "34px 44px 0", fontSize: 34, fontWeight: 700, letterSpacing: 1 }}>
          {brand ? brand.toUpperCase() : ""}
        </div>
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Band text={text.line1} size={size1} fill="#ffffff" color={INK} />
          <div style={{ display: "flex", alignItems: "center", marginTop: 14 }}>
            <div style={{ display: "flex", width: 150, height: 6, background: RED, marginRight: 40 }} />
            <Band text={text.keyword} size={size2} fill={RED} color="#ffffff" />
            <div style={{ display: "flex", width: 150, height: 6, background: RED, marginLeft: 40 }} />
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              marginTop: 34,
              background: YELLOW,
              color: INK,
              borderRadius: 40,
              padding: "10px 30px",
              fontSize: 34,
              fontWeight: 700,
            }}
          >
            <div style={{ display: "flex" }}>XAUUSD</div>
            <div style={{ display: "flex", margin: "0 14px" }}>
              <Arrow gold={text.gold} size={26} />
            </div>
            <div style={{ display: "flex" }}>{text.goldWords}</div>
          </div>
        </div>
        <div style={{ display: "flex", flexGrow: 1 }} />
        <div style={{ display: "flex", justifyContent: "space-between", padding: "0 40px 26px", fontSize: 20, color: "rgba(255,255,255,0.75)" }}>
          <div style={{ display: "flex" }}>{photo ? `Photo: ${photo.credit}` : ""}</div>
          <div style={{ display: "flex" }}>Education, not financial advice</div>
        </div>
      </div>
    </div>
  );
}

type Font = { name: string; data: Buffer; weight: 400 | 700 | 900; style: "normal" | "italic" };
let fonts: Promise<Font[]> | null = null;

/** Inter and Inter Display, shipped with the code (SIL Open Font Licence, see social/fonts/OFL.txt). */
function thumbFonts(): Promise<Font[]> {
  const dir = join(process.cwd(), "src/lib/social/fonts");
  fonts ??= Promise.all([
    readFile(join(dir, "Inter-Regular.otf")),
    readFile(join(dir, "Inter-Bold.otf")),
    readFile(join(dir, "InterDisplay-BlackItalic.otf")),
  ])
    .then(([regular, bold, black]): Font[] => [
      { name: "Inter", data: regular, weight: 400, style: "normal" },
      { name: "Inter", data: bold, weight: 700, style: "normal" },
      { name: "InterDisplay", data: black, weight: 900, style: "italic" },
    ])
    .catch(() => {
      console.warn("pictures: Inter could not be read; the thumbnail uses the default font");
      return [];
    });
  return fonts;
}

/**
 * The thumbnail as image bytes. JPEG when sharp is there (it ships with
 * Next.js), so a photo thumbnail stays well under the 2 MB a brand's site
 * copies; PNG otherwise.
 */
export async function drawThumbnail(input: ThumbInput): Promise<{ bytes: Uint8Array; type: "image/jpeg" | "image/png" }> {
  const loaded = await thumbFonts();
  const res = new ImageResponse(<Thumb {...input} />, { width: THUMB_W, height: THUMB_H, ...(loaded.length ? { fonts: loaded } : {}) });
  const png = Buffer.from(await res.arrayBuffer());
  try {
    const sharp = (await import("sharp")).default;
    const jpeg = await sharp(png).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
    return { bytes: new Uint8Array(jpeg), type: "image/jpeg" };
  } catch {
    return { bytes: new Uint8Array(png), type: "image/png" };
  }
}
