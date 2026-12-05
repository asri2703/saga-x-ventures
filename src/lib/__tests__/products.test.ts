import fs from "node:fs";
import path from "node:path";
import { expect, test } from "vitest";
import { isHqPath } from "./hq-scope";
import {
  products,
  retailProducts,
  ibProducts,
  getProduct,
  outbound,
} from "@/lib/products";
import { fukyaaPlans, pamm } from "@/lib/commercial";

test("the invite codes are per account type, not per product", () => {
  // The cent code changed on 25 November 2026: OQVHB73609 opens the account
  // on a tighter spread than TRMRV13456 did, which on a cent account —
  // small positions, taken often — is most of the difference.
  expect(outbound["broker-cent"]).toContain("invitid=004VL9-OQVHB73609");
  expect(outbound["broker-cent"]).not.toContain("TRMRV13456");
  expect(outbound["broker-standard"]).toContain("invitid=1AA974-WAVJR35865");
  expect(outbound["broker-cent"]).not.toEqual(outbound["broker-standard"]);
});

test("each existing product names its account type", () => {
  // Copytrade does not exist until Task 2; its assertion lives there.
  expect(getProduct("fukyaa")!.account).toBe("cent");
  expect(getProduct("mastery-signal")!.account).toBe("standard");
});

test("the PAMM join link stays empty until the master account exists", () => {
  // The address carries the master's own id, and a wrong one would put
  // somebody's money in another manager's pool. Empty is the honest state
  // while the account is being opened: the step renders as text, and the
  // /go route answers 404 rather than redirecting anywhere.
  expect(outbound["pamm-join"]).toBe("");
});

test("the two Mastery routes are counted apart", () => {
  // The whole reason /go exists is that a click has to be attributable. The
  // subscription and the broker route are two different offers on the same
  // site, so sharing one key would make them one number.
  expect(outbound["mastery-membership"]).not.toBe(
    outbound["mastery-broker-access"],
  );
  expect(outbound["mastery-broker-access"]).toContain("masterysignal.com");
});

test("every outbound link on a page goes through /go", () => {
  // A raw https href in a page is a click that leaves without being counted.
  // `/go/<key>` is the only way out, and the keys above are the only map.
  const pages = fs
    .readdirSync(path.join(process.cwd(), "src", "app"), {
      recursive: true,
      withFileTypes: true,
    })
    .filter((e) => e.isFile() && /\.tsx$/.test(e.name))
    .map((e) => path.join(e.parentPath, e.name))
    // HQ is internal: its outbound links (news sources, photo credits) are
    // not marketing clicks and are not counted through /go.
    .filter((file) => !isHqPath(file));

  expect(pages.length).toBeGreaterThan(5);
  for (const file of pages) {
    const text = fs.readFileSync(file, "utf8");
    for (const href of text.match(/href=\{?"https:\/\/[^"]+"/g) ?? []) {
      // The site's own canonical URL and schema links are not clicks.
      expect(href, file).toMatch(/schema\.org|sagaxventures\.com/);
    }
  }
});

test("every non-empty destination is an absolute https URL", () => {
  for (const [key, url] of Object.entries(outbound)) {
    if (url === "") continue;
    expect(url, key).toMatch(/^https:\/\//);
  }
});

test("fukyaa's deposit minimum is read from the packages, not typed in", () => {
  // It renders on /coaching, where nobody would think to look for it, so it
  // has to come from the same declaration the homepage prices.
  const fukyaa = getProduct("fukyaa")!;
  const smallest = Math.min(...fukyaaPlans.map((p) => p.depositUsd));
  expect(fukyaa.requirement()).toContain(String(smallest));
});

test("getProduct returns undefined for an unknown key", () => {
  expect(getProduct("nope")).toBeUndefined();
});

test("there are six products across two lanes", () => {
  expect(products).toHaveLength(6);
  expect(retailProducts).toHaveLength(4);
  expect(ibProducts).toHaveLength(2);
});

test("every product in navigation goes somewhere real", () => {
  // The header dropdown and the homepage fork render retailProducts only.
  // Mastery Signal is the one that leaves this site: it has a product site
  // of its own, and the owner sends people straight to it.
  for (const p of retailProducts) {
    if (p.external) {
      // Through /go, so the click is counted — the test below checks the key.
      expect(p.href, p.key).toMatch(/^\/go\//);
    } else {
      expect(p.href, p.key).toMatch(/^\/(pamm|fukyaa|coaching)$/);
    }
  }
});

test("no product states a deposit figure that is not in commercial.ts", () => {
  const allowed = [
    pamm.minimumUsd,
    ...fukyaaPlans.map((p) => p.depositUsd),
  ].map(String);
  for (const p of products) {
    const text = p.requirement() ?? "";
    for (const figure of text.match(/[\d,]+/g) ?? []) {
      expect(allowed, `${p.key}: ${text}`).toContain(figure.replace(/,/g, ""));
    }
  }
});

test("every product declares its lane, cta and account", () => {
  for (const p of products) {
    expect(["retail", "ib"], p.key).toContain(p.lane);
    expect(p.cta, p.key).toBeTruthy();
    expect(["cent", "standard", null], p.key).toContain(p.account);
  }
});

test("PAMM takes a standard account and Fukyaa a cent one", () => {
  // Not a detail: the deposit a reader sees in MT5 is the same number on a
  // standard account and a hundred times larger on a cent one, and the two
  // products say so in different words because of this line.
  expect(getProduct("pamm")!.account).toBe("standard");
  expect(getProduct("fukyaa")!.account).toBe("cent");
});

test("PAMM's minimum comes from the terms, not from prose", () => {
  expect(getProduct("pamm")!.requirement()).toContain(String(pamm.minimumUsd));
});

test("coaching is still the internal one", () => {
  expect(getProduct("coaching")!.external).toBe(false);
  expect(getProduct("coaching")!.href).toBe("/coaching");
});

test("each external product's first action points at a real outbound key", () => {
  for (const p of products.filter((p) => p.external)) {
    // A prefilled WhatsApp link carries ?m=<key>; the key is the path part.
    const key = p.href.replace("/go/", "").split("?")[0];
    expect(Object.keys(outbound), `${p.key} href`).toContain(key);
  }
});

test("Mastery Signal goes to its own site, not to a page here", () => {
  // It has a product site of its own that does this job better than a page
  // here can, so the menu and the footer send people there. Through /go
  // like every other outbound link, so the click is still counted and the
  // address is written down once.
  const mastery = getProduct("mastery-signal")!;
  expect(mastery.external).toBe(true);
  expect(mastery.href).toBe("/go/mastery-site");
  expect(outbound["mastery-site"]).toBe("https://www.masterysignal.com/");
});


test("every step that links out names a real outbound key", () => {
  for (const p of products) {
    for (const s of p.steps) {
      if (s.outbound) expect(Object.keys(outbound)).toContain(s.outbound);
    }
  }
});

test("every product opens in the visitor's own voice, not the product name", () => {
  for (const p of products) {
    expect(p.forWho.length, p.key).toBeGreaterThan(0);
    expect(p.forWho.toLowerCase()).not.toContain(p.name.toLowerCase());
  }
});

test("every product says what its button does, rather than guessing from a flag", () => {
  // The label used to be derived from `external`, so the moment Mastery
  // Signal got a page of its own its button read "See the classes" on a
  // product with no classes.
  for (const p of products) {
    expect(p.cta, p.key).toBeTruthy();
    expect(p.cta.length, p.key).toBeLessThan(24);
  }
  expect(getProduct("mastery-signal")!.cta).not.toMatch(/class/i);
});
