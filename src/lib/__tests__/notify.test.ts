import { beforeEach, expect, test, vi } from "vitest";
import type { Order } from "@/lib/checkout/orders";
import { site } from "@/lib/site";

/**
 * What the buyer and the owner are told.
 *
 * Resend and Telegram are faked at the network boundary, so the assertions
 * are on the message that would actually be sent — its recipient, its
 * reply-to, and the facts in it — rather than on which function was called.
 */

const sendEmail = vi.fn();
let fetchCalls: { url: string; body: string }[] = [];

vi.mock("resend", () => ({
  Resend: class {
    emails = { send: (...a: unknown[]) => sendEmail(...a) };
  },
}));

const ENV = {
  RESEND_API_KEY: "re_test",
  RESEND_FROM: "Saga X Ventures <no-reply@sagaxventures.com>",
  RESEND_REPLY_TO: "enquiry@sagaxventures.com",
  ADMIN_EMAIL: "owner@example.com",
  TELEGRAM_BOT_TOKEN: "bot-token",
  TELEGRAM_CHAT_ID: "999",
};

const {
  notifyBuyer,
  notifyOwner,
  notifyRegistration,
  notifyInvoice,
  notifyExpiring,
  notifyFeedStale,
} = await import("@/lib/notify");

const ORDER: Order = {
  id: "order-1",
  planKey: "year",
  amountSen: 87600,
  paidAmountSen: 87600,
  status: "paid",
  billplzBillId: "bill-1",
  buyerName: "Aminah",
  buyerEmail: "aminah@example.com",
  mt5Login: null,
  paidUntil: null,
  remindedAt: null,
  buyerPhone: "0123456789",
  paidAt: "2026-11-24T02:00:00Z",
  linkSentAt: null,
  notifiedAt: null,
  accessGrantedAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchCalls = [];
  Object.assign(process.env, ENV);
  sendEmail.mockResolvedValue({ data: { id: "email-1" }, error: null });
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    fetchCalls.push({ url: String(url), body: String(init?.body ?? "") });
    return new Response("{}", { status: 200 });
  });
});

test("the buyer is given the registration link", async () => {
  await notifyBuyer(ORDER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.to).toBe("aminah@example.com");
  expect(message.html).toContain("masterysignal.com/membership");
});

test("the buyer is told to register with the email they paid with", async () => {
  // It is the only thing joining the payment here to the account there.
  await notifyBuyer(ORDER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).toMatch(/same email/i);
});

test("the buyer's reply goes to the published address, not the owner's inbox", async () => {
  await notifyBuyer(ORDER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.replyTo).toBe("enquiry@sagaxventures.com");
  expect(JSON.stringify(message)).not.toContain("owner@example.com");
});

test("the buyer's email states the package and what was paid", async () => {
  await notifyBuyer(ORDER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).toContain("12 months");
  expect(message.html).toContain("876");
});

test("the owner's notification leads with how to reach the buyer", async () => {
  // He chases people who paid and never registered. The phone number is the
  // part he acts on.
  await notifyOwner(ORDER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.to).toBe("owner@example.com");
  expect(message.text).toContain("0123456789");
  expect(message.text).toContain("aminah@example.com");
  expect(fetchCalls[0].url).toContain("api.telegram.org");
  expect(fetchCalls[0].body).toContain("0123456789");
});

test("an amount mismatch is said plainly in the owner's notification", async () => {
  await notifyOwner({ ...ORDER, paidAmountSen: 9900 }, { amountMismatch: true });
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.subject).toMatch(/mismatch/i);
  expect(message.text).toContain("876");
  expect(message.text).toContain("99");
});

test("a missing telegram token still sends the email", async () => {
  // Telegram is not in the checkout gate for this reason.
  process.env.TELEGRAM_BOT_TOKEN = "";
  await notifyOwner(ORDER);
  expect(sendEmail).toHaveBeenCalled();
  expect(fetchCalls).toHaveLength(0);
});

test("a telegram failure does not stop the owner's email", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new Error("telegram down");
  });
  await expect(notifyOwner(ORDER)).resolves.toBeUndefined();
  expect(sendEmail).toHaveBeenCalled();
});

/* ------------------------------------------------------------------ *
 * What Resend does on failure, and what this has to do about it.
 * ------------------------------------------------------------------ */

test("a Resend error is raised, not swallowed", async () => {
  // The SDK does not throw on an API error — it resolves with
  // { data: null, error }. Ignoring that is a buyer who paid, received
  // nothing, and left no trace of why.
  sendEmail.mockResolvedValue({
    data: null,
    error: { name: "validation_error", message: "domain is not verified" },
  });
  await expect(notifyBuyer(ORDER)).rejects.toThrow(/not verified/);
});

test("the owner's email failing still sends the telegram", async () => {
  // Two channels exist so that one failing is not silence. Awaiting the
  // email first made the second conditional on the first.
  sendEmail.mockRejectedValue(new Error("resend unreachable"));
  await expect(notifyOwner(ORDER)).rejects.toThrow();
  expect(fetchCalls[0]?.url).toContain("api.telegram.org");
});

test("the owner's telegram failing still sends the email", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new Error("telegram down");
  });
  await notifyOwner(ORDER);
  expect(sendEmail).toHaveBeenCalled();
});

test("a missing sender address is raised rather than sent as empty", async () => {
  // RESEND_FROM is not in the checkout gate, and an empty from fails exactly
  // like an outage.
  process.env.RESEND_FROM = "";
  await expect(notifyBuyer(ORDER)).rejects.toThrow(/RESEND_FROM/);
});

test("a missing ADMIN_EMAIL is raised rather than sent to nobody", async () => {
  process.env.ADMIN_EMAIL = "";
  await expect(notifyOwner(ORDER)).rejects.toThrow(/ADMIN_EMAIL/);
});

test("the buyer's name cannot inject markup into their own email", async () => {
  await notifyBuyer({ ...ORDER, buyerName: '<img src=x onerror="alert(1)">' });
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  /* Narrowed from "no <img anywhere" when the emails gained a header: the
     layout has an image of its own, and a test that forbids every image
     forbids the brand rather than the injection. What must not appear is
     THIS img and anything it carries. */
  expect(message.html).toContain("&lt;img src=x");
  // The header has exactly one image of its own, and the name added none.
  expect(message.html.match(/<img/g)).toHaveLength(1);
  // Escaped quotes cannot close an attribute, so nothing here is live.
  expect(message.html).not.toContain('onerror="');
});

/* ------------------------------------------------------------------ *
 * A registration with nothing to pay
 * ------------------------------------------------------------------ */

const REGISTRATION: Order = {
  ...ORDER,
  id: "order-2",
  planKey: "included-vps",
  amountSen: 0,
  paidAmountSen: null,
  status: "registered",
  billplzBillId: null,
  mt5Login: "000000",
  paidAt: null,
};

test("the owner is sent the account to connect, not just a name", async () => {
  // Without the login number the message says somebody registered and not
  // which account to attach to the server, which is the whole instruction.
  await notifyRegistration(REGISTRATION);
  const owner = (sendEmail.mock.calls as [Record<string, string>][])
    .map(([message]) => message)
    .find((message) => message.to === "owner@example.com");

  expect(owner).toBeDefined();
  expect(owner!.text).toContain("000000");
  expect(owner!.text).toContain("0123456789");
  expect(owner!.text).toContain("Server Included");
});

test("the client is copied on their own registration", async () => {
  await notifyRegistration(REGISTRATION);
  const copy = (sendEmail.mock.calls as [Record<string, string>][])
    .map(([message]) => message)
    .find((message) => message.to === "aminah@example.com");

  expect(copy).toBeDefined();
  expect(copy!.html).toContain("000000");
  // Their reply reaches the published address, never the owner's inbox.
  expect(copy!.replyTo).toBe("enquiry@sagaxventures.com");
  expect(JSON.stringify(copy)).not.toContain("owner@example.com");
});

test("a registration never claims a payment was taken", async () => {
  // Nothing is charged on this package. An email that thanked somebody for
  // a payment would be the site's own words contradicting their bank.
  await notifyRegistration(REGISTRATION);
  const everything = JSON.stringify(sendEmail.mock.calls);
  expect(everything).not.toMatch(/paid|payment|thank you for your purchase/i);
});

/* A paid AI Auto Trade order is not a Mastery one. */

const PAID_SERVER: Order = {
  ...ORDER,
  id: "order-3",
  planKey: "rented-vps",
  amountSen: 10000,
  paidAmountSen: 10000,
  mt5Login: "000000",
};

test("a paid server rental is never sent the Mastery registration link", async () => {
  // Both products land in the same callback. Sending this buyer to a
  // membership page on another site gives them a link to something they
  // did not buy and cannot use.
  await notifyBuyer(PAID_SERVER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).not.toContain("masterysignal.com");
  expect(message.html).toContain("000000");
});

test("the owner's notification for a rental names the account to connect", async () => {
  await notifyOwner(PAID_SERVER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.text).toContain("000000");
  expect(message.text).not.toContain("Mastery Signal");
});

/* ------------------------------------------------------------------ *
 * The document a client is actually holding
 * ------------------------------------------------------------------ */

const UNPAID_SERVER: Order = {
  ...PAID_SERVER,
  id: "order-4",
  status: "pending",
  paidAmountSen: null,
  paidAt: null,
};

test("an unpaid bill is sent as an invoice, with the way to pay it", async () => {
  await notifyInvoice(UNPAID_SERVER, "https://www.billplz.com/bills/abc123");
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];

  expect(message.to).toBe("aminah@example.com");
  expect(message.html).toContain("https://www.billplz.com/bills/abc123");
  expect(message.html).toMatch(/invoice/i);
  // The figure it is an invoice for, and the account it is about.
  expect(message.html).toContain("RM100");
  expect(message.html).toContain("000000");
});

test("an invoice never says the money arrived", async () => {
  await notifyInvoice(UNPAID_SERVER, "https://www.billplz.com/bills/abc123");
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).not.toMatch(/payment received|you paid|thank you for your payment/i);
});

test("a settled payment is sent as a receipt", async () => {
  await notifyBuyer(PAID_SERVER);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).toMatch(/receipt/i);
  expect(message.html).toContain("RM100");
});

test("every client email carries the header", async () => {
  // Unbranded text is the shape phishing has, and the person reading it has
  // just sent money.
  for (const run of [
    () => notifyBuyer(PAID_SERVER),
    () => notifyRegistration(REGISTRATION),
    () => notifyInvoice(UNPAID_SERVER, "https://www.billplz.com/bills/abc123"),
  ]) {
    sendEmail.mockClear();
    await run();
    const client = (sendEmail.mock.calls as [Record<string, string>][])
      .map(([message]) => message)
      .find((message) => message.to === "aminah@example.com");

    expect(client!.html).toContain("/email/mark.png");
    // The brand as configured, not the words: the header carries whatever
    // the business calls itself, and that changed once already.
    expect(client!.html).toContain(site.name);
  }
});

/* ------------------------------------------------------------------ *
 * Before the month runs out
 * ------------------------------------------------------------------ */

const EXPIRING: Order = {
  ...PAID_SERVER,
  id: "order-5",
  paidUntil: "2026-12-27T03:00:00.000Z",
};

test("the reminder says when the server stops and how to keep it", async () => {
  await notifyExpiring(EXPIRING);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];

  expect(message.to).toBe("aminah@example.com");
  expect(message.html).toMatch(/reminder/i);
  expect(message.html).toContain("27 Dec");
  expect(message.html).toContain("000000");
  // The way back in, which is the whole reason for sending it.
  expect(message.html).toContain("/fukyaa");
});

test("the reminder never says anything will be taken automatically", async () => {
  // One payment buys one month. A line that hints at a renewal nobody
  // agreed to is the thing this arrangement exists not to be.
  await notifyExpiring(EXPIRING);
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.html).not.toMatch(/auto-?renew|will be charged|we will debit/i);
});

/**
 * The feed alert.
 *
 * This is the one message nobody is waiting for, which is why it has to be
 * readable at a glance on a phone: which account, how long, and where to
 * look. It goes to Telegram as well as email because the outage it reports
 * lasted nine days the first time, and an unread inbox is how.
 */

test("a stopped feed names the account, the login and how long", async () => {
  await notifyFeedStale({
    stale: [{ label: "Jade", login: 11111111, quietFor: 26 * 60 * 60 * 1000 }],
    recovered: [],
  });

  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.to).toBe("owner@example.com");
  expect(message.subject).toMatch(/stopped/i);
  expect(message.subject).toContain("Jade");
  // The login is what finds the terminal on the VPS; the label alone means
  // opening all four to work out which one is quiet.
  expect(message.text).toContain("11111111");
  expect(message.text).toMatch(/1 day|26 hours/);
  expect(fetchCalls[0]?.url).toContain("api.telegram.org");
});

test("an account that never reported says so rather than guessing a duration", async () => {
  await notifyFeedStale({
    stale: [{ label: "Topaz", login: 22222222, quietFor: null }],
    recovered: [],
  });
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.text).toMatch(/never/i);
  expect(message.text).not.toMatch(/NaN|Invalid/);
});

test("a recovery is its own message, and does not read as a failure", async () => {
  await notifyFeedStale({
    stale: [],
    recovered: [{ label: "Amber", login: 33333333 }],
  });
  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.subject).toMatch(/back/i);
  expect(message.subject).not.toMatch(/stopped/i);
  expect(message.text).toContain("Amber");
});

test("a run carrying both does not call the recovered account stopped", async () => {
  // Found by running the real send path: the subject joined every name in
  // the message, so a run that reported one outage and one recovery read
  // "Record feed stopped - Probe, Jade" with Jade the one that had just
  // come back. The owner reads the subject on a phone and goes to the VPS
  // for whichever account it names; naming the healthy one sends him to
  // the wrong terminal while the real outage keeps running.
  await notifyFeedStale({
    stale: [{ label: "Onyx", login: 11111111, quietFor: 9 * 60 * 60 * 1000 }],
    recovered: [{ label: "Jade", login: 22222222 }],
  });

  const [message] = sendEmail.mock.calls[0] as [Record<string, string>];
  expect(message.subject).toMatch(/stopped/i);
  expect(message.subject).toContain("Onyx");
  expect(message.subject).not.toContain("Jade");
  // Both still appear in the body, each under its own heading.
  expect(message.text).toContain("Onyx");
  expect(message.text).toContain("Jade");
});

test("a Telegram reset is retried, because that is the channel he reads", async () => {
  // Also found by running it for real: one attempt out of four died with
  // ECONNRESET, and the failure was swallowed. Email still goes, but the
  // route writes "already told him" straight after and never tries again
  // - so a transient reset plus an unread inbox is the nine-day silence
  // this alert exists to prevent.
  let attempts = 0;
  vi.stubGlobal("fetch", async (url: string, init?: { body?: string }) => {
    attempts += 1;
    if (attempts === 1) throw new TypeError("fetch failed");
    fetchCalls.push({ url: String(url), body: String(init?.body ?? "") });
    return new Response("{}", { status: 200 });
  });

  await notifyFeedStale({
    stale: [{ label: "Jade", login: 11111111, quietFor: 4 * 60 * 60 * 1000 }],
    recovered: [],
  });

  expect(attempts).toBeGreaterThan(1);
  expect(fetchCalls[0]?.url).toContain("api.telegram.org");
  // The email is the record and goes regardless of the chat.
  expect(sendEmail).toHaveBeenCalledOnce();
});

test("Telegram being down does not stop the email", async () => {
  vi.stubGlobal("fetch", async () => {
    throw new TypeError("fetch failed");
  });

  await notifyFeedStale({
    stale: [{ label: "Jade", login: 11111111, quietFor: 4 * 60 * 60 * 1000 }],
    recovered: [],
  });
  expect(sendEmail).toHaveBeenCalledOnce();
});

test("nothing to report sends nothing at all", async () => {
  await notifyFeedStale({ stale: [], recovered: [] });
  expect(sendEmail).not.toHaveBeenCalled();
  expect(fetchCalls).toHaveLength(0);
});
