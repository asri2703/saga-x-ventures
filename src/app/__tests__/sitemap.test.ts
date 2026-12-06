import { expect, test } from "vitest";
import sitemap from "@/app/sitemap";

const paths = async () =>
  (await sitemap()).map((e) => e.url.replace("https://sagaxventures.com", ""));

test("no agency service URLs remain in the sitemap", async () => {
  expect((await paths()).some((p) => p.startsWith("/services"))).toBe(false);
});

test("the sitemap lists the trading pages", async () => {
  expect(await paths()).toEqual(
    expect.arrayContaining([
      "",
      "/pamm",
      "/fukyaa",
      "/coaching",
      "/events",
      "/learn",
      "/contact",
      "/privacy",
    ]),
  );
});

test("the logged redirect route is not offered to crawlers", async () => {
  expect((await paths()).some((p) => p.startsWith("/go"))).toBe(false);
});

test("every entry is an absolute URL on the real domain", async () => {
  for (const e of await sitemap()) {
    expect(e.url).toMatch(/^https:\/\/sagaxventures\.com/);
  }
});

test("the retired Mastery page is not offered to a crawler", async () => {
  // It is gone, and the product lives on its own site. A sitemap that
  // lists a URL which no longer exists is exactly what produces Search
  // Console's "Submitted URL not found (404)" — the one error this whole
  // change was made to avoid.
  expect(await paths()).not.toContain("/mastery-signal");
});

test("the retired Mastery page redirects rather than 404s", async () => {
  // Anyone holding an old link — a bookmark, a message, a crawler that saw
  // it on a preview — lands on the product's own site instead of nothing.
  // Permanent, so a search engine moves any standing it had across.
  const { default: config } = await import("../../../next.config");
  const rules = await config.redirects!();
  const rule = rules.find((r) => r.source === "/mastery-signal");
  expect(rule).toBeDefined();
  expect(rule!.destination).toBe("https://www.masterysignal.com/");
  expect(rule!.permanent).toBe(true);
});

test("the retired About page is not offered to a crawler", async () => {
  // The page is gone: who Asri is now lives on the homepage's dark band
  // rather than on a page of its own. A sitemap that still lists it is
  // what produces Search Console's "Submitted URL not found (404)".
  expect(await paths()).not.toContain("/about");
});

test("the retired About page redirects rather than 404s", async () => {
  // It was in the nav and the footer of every page for months, so links
  // to it exist in messages and in whatever a crawler already saw.
  // Permanent, so any standing the URL had moves to the homepage.
  const { default: config } = await import("../../../next.config");
  const rules = await config.redirects!();
  const rule = rules.find((r) => r.source === "/about");
  expect(rule).toBeDefined();
  expect(rule!.destination).toBe("/");
  expect(rule!.permanent).toBe(true);
});

test("the old Writing section redirects to Learn, posts and all", async () => {
  // /blog was in the nav and the footer of every page. It published
  // nothing, so no slug needs mapping one-to-one — but a crawler that saw
  // the URL, or anyone holding a link, must land on the section rather
  // than on a 404.
  const { default: config } = await import("../../../next.config");
  const rules = await config.redirects!();
  for (const source of ["/blog", "/blog/:slug"]) {
    const rule = rules.find((r) => r.source === source);
    expect(rule, `${source} has no redirect`).toBeDefined();
    expect(rule!.destination).toBe("/learn");
    expect(rule!.permanent).toBe(true);
  }
});

test("the retired Writing section is not offered to a crawler", async () => {
  const listed = await paths();
  expect(listed).not.toContain("/blog");
  expect(listed.some((p) => p.startsWith("/blog/"))).toBe(false);
});
