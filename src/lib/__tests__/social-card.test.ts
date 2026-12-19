import { describe, expect, it } from "vitest";
import { cardTextFrom, clip, goldFrom, parseCardReply, siteFrom } from "@/lib/social/card";
import { licenceLabel, parseFreePhotos, topicFor } from "@/lib/pictures/official";

/**
 * The card an article goes out with on social, and the real photo behind it.
 * Asri asked for a picture that says what the article is about (18 Dec 2026).
 */

const article = {
  title: "Hormuz tanker strikes test how long the US can hold its naval posture",
  body: {
    dek: "Tanker strikes surge near the Strait of Hormuz. Markets weigh safe-haven demand.",
    sections: [
      { heading: "What happened", text: "According to Al Jazeera, tanker strikes have surged around the Strait of Hormuz as Iran pushes back. More follows." },
      { heading: "Why it matters", text: "The strait is a key oil route." },
      { heading: "What it means for gold and FX", text: "Gold is likely to get moderate support from safe-haven demand. Higher oil may limit gains." },
      { heading: "What to watch", text: "Watch for more tanker attacks, oil prices and talks. A clear easing would weaken the case." },
    ],
  },
};

describe("card words", () => {
  it("takes the fact, gold and what to watch from the article itself, without naming the outlet", () => {
    const t = cardTextFrom(article);
    expect(t.fact).toBe("Tanker strikes have surged around the Strait of Hormuz as Iran pushes back.");
    expect(t.fact).not.toMatch(/Al Jazeera/);
    expect(t.gold).toBe("up");
    expect(t.goldWord).toBe("Support for gold");
    expect(t.watch).toBe("More tanker attacks, oil prices and talks.");
  });
  it("lets the screen's call on gold win", () => {
    expect(cardTextFrom(article, "down").gold).toBe("down");
  });
  it("reads gold's direction from the gold section's first sentence", () => {
    expect(goldFrom("Gold may come under pressure as yields rise. Later it could gain.")).toBe("down");
    expect(goldFrom("Gold faces mixed forces.")).toBe("flat");
  });
  it("cuts long words at a word with an ellipsis", () => {
    const c = clip("one two three four five six seven", 20);
    expect([...c].length).toBeLessThanOrEqual(20);
    expect(c.endsWith("…")).toBe(true);
    expect(clip("short", 20)).toBe("short");
  });
  it("accepts a model's card only when every field is there and it calls no trade", () => {
    const good = '{"title":"Hormuz strikes test US staying power","fact":"Tanker attacks surge near Hormuz.","gold":"up","gold_word":"Moderate support","drivers":["Safe-haven demand","Oil firmer"],"watch":"More tanker attacks, oil prices"}';
    expect(parseCardReply(good)).toMatchObject({ gold: "up", drivers: ["Safe-haven demand", "Oil firmer"] });
    expect(parseCardReply(good.replace('"gold":"up"', '"gold":"sideways"'))).toBeNull();
    expect(parseCardReply(good.replace("Moderate support", "Buy the dip"))).toBeNull();
    expect(parseCardReply("no json here")).toBeNull();
  });
  it("names the site from the post's link", () => {
    expect(siteFrom("https://www.masterysignal.com")).toBe("masterysignal.com");
    expect(siteFrom(null)).toBeNull();
  });
});

describe("free photos", () => {
  it("matches a story to its subject", () => {
    expect(topicFor("Hormuz tanker strikes test US naval posture")?.key).toBe("hormuz");
    expect(topicFor("BOJ set to hike to 1.5%, but Ueda's tone may decide the yen")?.key).toBe("boj");
    expect(topicFor("Gold steadies ahead of US data")).toBeNull();
  });

  const page = (licence: string, artist = "U.S. Navy", w = 1600, h = 1000, file = "Ship.jpg") => ({
    index: 1,
    imageinfo: [
      {
        thumburl: `https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/${file}/1600px-${file}`,
        descriptionurl: `https://commons.wikimedia.org/wiki/File:${file}`,
        thumbwidth: w,
        thumbheight: h,
        extmetadata: { LicenseShortName: { value: licence }, Artist: { value: artist } },
      },
    ],
  });
  const answer = (...pages: unknown[]) => ({ query: { pages: Object.fromEntries(pages.map((p, i) => [String(i), p])) } });

  it("takes public domain, CC0 and CC BY, with the licence in the credit", () => {
    expect(parseFreePhotos(answer(page("Public domain")))[0]?.credit).toBe("U.S. Navy / Wikimedia Commons, public domain");
    expect(parseFreePhotos(answer(page("CC BY 4.0", "Jane Doe")))[0]?.credit).toBe("Jane Doe / Wikimedia Commons, CC BY 4.0");
    expect(parseFreePhotos(answer(page("CC0")))).toHaveLength(1);
  });
  it("refuses share-alike, non-commercial and no-derivatives licences", () => {
    for (const l of ["CC BY-SA 4.0", "CC BY-NC 2.0", "CC BY-ND 3.0", "GFDL"]) {
      expect(parseFreePhotos(answer(page(l)))).toEqual([]);
    }
  });
  it("refuses news agency photos and portrait crops", () => {
    expect(parseFreePhotos(answer(page("Public domain", "Reuters")))).toEqual([]);
    expect(parseFreePhotos(answer(page("Public domain", "U.S. Navy", 800, 1200)))).toEqual([]);
  });
  it("labels licences plainly", () => {
    expect(licenceLabel("PD-USGov")).toBe("public domain");
    expect(licenceLabel("cc-by 2.0")).toBe("CC BY 2.0");
  });
});

describe("oil stories get an oil photo", () => {
  it("matches sanctions on Iranian oil and petrochemicals", () => {
    expect(topicFor("US widens Iran oil and petrochemical sanctions; gold may firm")?.key).toBe("oil");
  });
});
