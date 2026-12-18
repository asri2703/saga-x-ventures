import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GqlEnum, RISK_LINE, createPostMutation, gqlValue, postText, skipReason, socialConfig, uploadName } from "@/lib/social/buffer";

/**
 * Every published article goes to social through Buffer at once. These hold
 * the parts that decide whether, where and what it posts.
 */

const ID = "6a78c436b2d9d5774346a6bc";

describe("socialConfig", () => {
  it("is off without a token or channels", () => {
    expect(socialConfig({})).toEqual({ off: "BUFFER_ACCESS_TOKEN is not set." });
    expect(socialConfig({ BUFFER_ACCESS_TOKEN: "t" })).toEqual({ off: "BUFFER_CHANNEL_IDS is not set." });
  });
  it("stops on SOCIAL_POST_OFF whatever else is set", () => {
    expect(socialConfig({ SOCIAL_POST_OFF: "1", BUFFER_ACCESS_TOKEN: "t", BUFFER_CHANNEL_IDS: ID })).toEqual({ off: "SOCIAL_POST_OFF is set." });
  });
  it("reads channels and keeps only an https link", () => {
    const c = socialConfig({ BUFFER_ACCESS_TOKEN: "t", BUFFER_CHANNEL_IDS: `${ID}, nonsense`, SOCIAL_POST_LINK: "https://example.com" });
    expect(c).toEqual({ token: "t", channelIds: [ID], link: "https://example.com" });
    const bad = socialConfig({ BUFFER_ACCESS_TOKEN: "t", BUFFER_CHANNEL_IDS: ID, SOCIAL_POST_LINK: "javascript:alert(1)" });
    expect(bad).toMatchObject({ link: null });
  });
});

describe("postText", () => {
  const a = { title: "BOJ set to hike to 1.5%", dek: "The Bank of Japan is expected to raise rates. Ueda speaks after.", socialCaption: null };
  it("is the title, the first sentence, the risk line and the link", () => {
    expect(postText(a, "https://example.com")).toBe(
      `BOJ set to hike to 1.5%\n\nThe Bank of Japan is expected to raise rates.\n\n${RISK_LINE}\n\nhttps://example.com`,
    );
  });
  it("uses the caption Asri wrote, and always keeps the risk line", () => {
    expect(postText({ ...a, socialCaption: "Yen week." }, null)).toBe(`Yen week.\n\n${RISK_LINE}`);
  });
  it("stays within Threads' 500 characters", () => {
    expect([...postText({ ...a, socialCaption: "x".repeat(900) }, "https://example.com")].length).toBeLessThanOrEqual(500);
  });
});

describe("skipReason", () => {
  const ch = (service: string, over = {}) => ({ id: ID, name: "n", service, isDisconnected: false, isLocked: false, ...over });
  it("posts to Threads and Instagram with a picture", () => {
    expect(skipReason(ch("threads"), false)).toBeNull();
    expect(skipReason(ch("instagram"), true)).toBeNull();
  });
  it("skips TikTok, Instagram without a picture, and broken channels", () => {
    expect(skipReason(ch("tiktok"), true)).toMatch(/video/);
    expect(skipReason(ch("instagram"), false)).toMatch(/picture/);
    expect(skipReason(ch("threads", { isDisconnected: true }), true)).toMatch(/reconnect/);
    expect(skipReason(undefined, true)).toMatch(/not found/);
  });
});

describe("every publish posts to social", () => {
  it("is called after auto-publish and after a manual publish", () => {
    const auto = fs.readFileSync(path.join(process.cwd(), "src/lib/articles/autopublish.ts"), "utf8");
    const desk = fs.readFileSync(path.join(process.cwd(), "src/app/apps/admin/(desk)/articles/actions.ts"), "utf8");
    expect(auto.indexOf("postArticleToSocial(")).toBeGreaterThan(auto.indexOf('setArticleStatus(articleId, "published")'));
    expect(desk).toMatch(/postArticleToSocial\(/);
  });
});

describe("Buffer request shape", () => {
  it("quotes strings safely and leaves enums bare", () => {
    expect(gqlValue('say "hi"\nnow')).toBe('"say \\"hi\\"\\nnow"');
    expect(gqlValue({ instagram: { type: new GqlEnum("post"), shouldShareToFeed: true } })).toBe(
      "{ instagram: { type: post, shouldShareToFeed: true } }",
    );
    expect(gqlValue(new GqlEnum("post) { evil"))).toBe("null");
  });
  it("attaches the picture by the id Buffer gave it, as Buffer's API asks", () => {
    const m = createPostMutation({ channelId: ID, text: "Hello", assetId: "abc123", metadata: null });
    expect(m).toContain(`channelId: "${ID}"`);
    expect(m).toContain('assets: [{ image: { id: "abc123" } }]');
    expect(m).toContain("mode: shareNow");
    expect(m).not.toContain("url");
  });
  it("leaves assets out when there is no picture", () => {
    expect(createPostMutation({ channelId: ID, text: "Hello", assetId: null, metadata: null })).not.toContain("assets");
  });
  it("names the upload with the picture's own extension", () => {
    expect(uploadName("https://x.supabase.co/a/b/1797.png", "id1")).toBe("article-id1.png");
    expect(uploadName("https://upload.wikimedia.org/x/Dollar.JPEG?utm=1", "id2")).toBe("article-id2.jpg");
    expect(uploadName("https://images.unsplash.com/photo-1?w=1200", "id3")).toBe("article-id3.jpg");
  });
});
