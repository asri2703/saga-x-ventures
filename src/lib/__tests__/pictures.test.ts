import { describe, expect, it } from "vitest";
import { insightPicturePrompt, isPictureKind, MAX_UPLOAD_BYTES, photoQuery, pictureCaption, sniffImage } from "../pictures/rules";
import { isLibraryUrl, parseCommonsList, parsePexelsList, parseUnsplashList } from "../terminal/images";
import { isPredictionHeading } from "../insights/write";

describe("isPictureKind", () => {
  it("accepts every kind that has a table behind it, and nothing else", () => {
    // A kind that passes this guard is used to pick a table in
    // pictures/store.ts, so a value accepted here without a table there
    // would reach Supabase as `undefined` and fail at the query.
    expect(isPictureKind("article")).toBe(true);
    expect(isPictureKind("insight")).toBe(true);
    expect(isPictureKind("education")).toBe(true);
    expect(isPictureKind("guide")).toBe(false);
    expect(isPictureKind("")).toBe(false);
  });
});

describe("sniffImage", () => {
  it("reads JPG, PNG and WebP from their first bytes", () => {
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("image/png");
    const webp = new TextEncoder().encode("RIFF\u0000\u0000\u0000\u0000WEBPVP8 ");
    expect(sniffImage(webp)).toBe("image/webp");
  });
  it("refuses anything else, whatever the file is called", () => {
    expect(sniffImage(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("GIF89a"))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
  it("keeps uploads under Vercel's request limit", () => {
    expect(MAX_UPLOAD_BYTES).toBeLessThan(4.5 * 1024 * 1024);
  });
});

describe("pictureCaption", () => {
  it("labels AI pictures and credits library photographers", () => {
    expect(pictureCaption("ai", null)).toBe("AI illustration");
    expect(pictureCaption("unsplash", "Jane Doe")).toBe("Photo: Jane Doe / Unsplash");
    expect(pictureCaption("pexels", "Sam Lee")).toBe("Photo: Sam Lee / Pexels");
    expect(pictureCaption("wikimedia", "Ann / Wikimedia Commons, CC BY 4.0")).toBe("Photo: Ann / Wikimedia Commons, CC BY 4.0");
  });
  it("shows an upload's credit only when one was typed", () => {
    expect(pictureCaption("upload", "  Mastery Signal ")).toBe("Photo: Mastery Signal");
    expect(pictureCaption("upload", "")).toBeNull();
    expect(pictureCaption(null, null)).toBeNull();
  });
});

describe("picture helpers", () => {
  it("knows the two kinds", () => {
    expect(isPictureKind("article")).toBe(true);
    expect(isPictureKind("insight")).toBe(true);
    expect(isPictureKind("users")).toBe(false);
  });
  it("starts an insight's prompt from its topic and direction", () => {
    expect(insightPicturePrompt("CPI inflation", "up")).toContain("CPI inflation");
    expect(insightPicturePrompt("CPI inflation", "down")).toContain("gold in shadow");
  });
  it("turns a title into a short search", () => {
    expect(photoQuery("Tariffs look set to last, even under a future Democratic White House")).toBe("Tariffs look set last even");
  });
});

describe("library lists", () => {
  it("lists every usable Unsplash result with a thumbnail and credit", () => {
    const user = (n: string) => ({ name: n, links: { html: `https://unsplash.com/@${n}` } });
    const list = parseUnsplashList({
      results: [
        { urls: { raw: "https://images.unsplash.com/a" }, user: user("a"), links: { download_location: "https://api.unsplash.com/d/a" } },
        { urls: { raw: "https://evil.example/b" }, user: user("b"), links: {} },
        { urls: { raw: "https://images.unsplash.com/c?ixid=1" }, user: user("c"), links: {} },
      ],
    });
    expect(list).toHaveLength(2);
    expect(list[0].thumb).toContain("w=400");
    expect(list[1].url).toContain("?ixid=1&w=1200");
  });
  it("lists Pexels and Commons results", () => {
    const pexels = parsePexelsList({
      photos: [{ src: { landscape: "https://images.pexels.com/1.jpg", medium: "https://images.pexels.com/1m.jpg" }, photographer: "P", url: "https://www.pexels.com/photo/1" }],
    });
    expect(pexels[0]).toMatchObject({ thumb: "https://images.pexels.com/1m.jpg", source: "pexels" });
    const commons = parseCommonsList({
      query: {
        pages: {
          1: {
            index: 1,
            imageinfo: [
              {
                thumburl: "https://upload.wikimedia.org/x.jpg",
                descriptionurl: "https://commons.wikimedia.org/wiki/File:x.jpg",
                thumbwidth: 1200,
                thumbheight: 700,
                extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, Artist: { value: "Ann" } },
              },
            ],
          },
        },
      },
    });
    expect(commons).toHaveLength(1);
  });
  it("only accepts photos hotlinked from the library they claim", () => {
    expect(isLibraryUrl("https://images.unsplash.com/photo-1", "unsplash")).toBe(true);
    expect(isLibraryUrl("https://images.pexels.com/1.jpg", "unsplash")).toBe(false);
    expect(isLibraryUrl("http://images.unsplash.com/photo-1", "unsplash")).toBe(false);
    expect(isLibraryUrl("https://upload.wikimedia.org.evil.com/x.jpg", "wikimedia")).toBe(false);
    expect(isLibraryUrl("https://images.unsplash.com/x", "upload")).toBe(false);
  });
});

describe("isPredictionHeading", () => {
  it("finds the prediction under its new and old names", () => {
    expect(isPredictionHeading("Market prediction")).toBe(true);
    expect(isPredictionHeading("Ramalan pasaran")).toBe(true);
    expect(isPredictionHeading("Our call")).toBe(true);
    expect(isPredictionHeading("What to watch")).toBe(false);
  });
});
