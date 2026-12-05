import { beforeEach, expect, test, vi } from "vitest";

/**
 * The hourly check that the record feed is still arriving.
 *
 * The decision itself is tested in record-watch.test.ts. What is tested
 * here is the part that can lose an alert: the order of the send and the
 * write. A row written before the email goes out is an outage the owner is
 * never told about, which is the exact failure this endpoint exists to
 * prevent, so it has its own test.
 *
 * The database and the mailer are faked; the auth check and the rule are
 * real.
 */

const SECRET = "c".repeat(40);

const feedReadings = vi.fn();
const alertedLogins = vi.fn();
const markAlerted = vi.fn();
const clearAlerted = vi.fn();
const notifyFeedStale = vi.fn();

let accounts = [
  { key: "master", login: 11111111, label: "Jade", unit: "cent" as const },
  { key: "second", login: 22222222, label: "Onyx", unit: "cent" as const },
];

vi.mock("@/lib/record-watch", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/record-watch")>();
  return {
    ...real,
    feedReadings: (...a: unknown[]) => feedReadings(...a),
    alertedLogins: (...a: unknown[]) => alertedLogins(...a),
    markAlerted: (...a: unknown[]) => markAlerted(...a),
    clearAlerted: (...a: unknown[]) => clearAlerted(...a),
  };
});
vi.mock("@/lib/notify", () => ({
  notifyFeedStale: (...a: unknown[]) => notifyFeedStale(...a),
}));
vi.mock("@/lib/record-accounts", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/record-accounts")>();
  return { ...real, recordAccounts: () => accounts };
});

const { GET } = await import("@/app/api/record/watch/route");

const req = (token = SECRET) =>
  new Request("https://sagaxventures.com/api/record/watch", {
    headers: { authorization: `Bearer ${token}` },
  });

/** Hours ago, as the database would hand it back. */
const ago = (hours: number) => new Date(Date.now() - hours * 3_600_000);

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CRON_SECRET = SECRET;
  accounts = [
    { key: "master", login: 11111111, label: "Jade", unit: "cent" },
    { key: "second", login: 22222222, label: "Onyx", unit: "cent" },
  ];
  feedReadings.mockResolvedValue([
    { login: 11111111, label: "Jade", newest: ago(1) },
    { login: 22222222, label: "Onyx", newest: ago(1) },
  ]);
  alertedLogins.mockResolvedValue(new Set<number>());
  notifyFeedStale.mockResolvedValue(undefined);
});

test("closed when the cron secret is not set", async () => {
  delete process.env.CRON_SECRET;
  expect((await GET(req())).status).toBe(503);
  expect(feedReadings).not.toHaveBeenCalled();
});

test("a wrong secret is refused before anything is read", async () => {
  expect((await GET(req("wrong"))).status).toBe(401);
  expect(feedReadings).not.toHaveBeenCalled();
});

test("a healthy feed sends nothing and writes nothing", async () => {
  const res = await GET(req());
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, stale: 0 });
  expect(notifyFeedStale).not.toHaveBeenCalled();
  expect(markAlerted).not.toHaveBeenCalled();
});

test("a stopped feed is reported, then remembered", async () => {
  feedReadings.mockResolvedValue([
    { login: 11111111, label: "Jade", newest: ago(26) },
    { login: 22222222, label: "Onyx", newest: ago(1) },
  ]);

  const res = await GET(req());
  expect(res.status).toBe(200);

  const [sent] = notifyFeedStale.mock.calls[0] as [
    { stale: { login: number }[]; recovered: unknown[] },
  ];
  expect(sent.stale.map((a) => a.login)).toEqual([11111111]);
  expect(markAlerted).toHaveBeenCalledWith([11111111]);
});

test("the row is written only after the email has gone", async () => {
  // Written first, a failed send leaves the account marked as reported and
  // the owner never hears about it — the outage goes silent for good. No
  // row means the next hour tries again, so the absence of a row is the
  // retry.
  feedReadings.mockResolvedValue([
    { login: 11111111, label: "Jade", newest: ago(26) },
    { login: 22222222, label: "Onyx", newest: ago(1) },
  ]);
  notifyFeedStale.mockRejectedValueOnce(new Error("resend is down"));

  expect((await GET(req())).status).toBe(500);
  expect(markAlerted).not.toHaveBeenCalled();
});

test("a feed that comes back clears its row", async () => {
  alertedLogins.mockResolvedValue(new Set([11111111]));

  const res = await GET(req());
  expect(res.status).toBe(200);

  const [sent] = notifyFeedStale.mock.calls[0] as [
    { stale: unknown[]; recovered: { login: number }[] },
  ];
  expect(sent.stale).toEqual([]);
  expect(sent.recovered.map((a) => a.login)).toEqual([11111111]);
  expect(clearAlerted).toHaveBeenCalledWith([11111111]);
});

test("a row for an account that was removed is cleared without an email", async () => {
  // Taking an account off the page is a decision, not a recovery. Left
  // behind, its row would also resurrect the alert if that login were ever
  // configured again.
  alertedLogins.mockResolvedValue(new Set([99999999]));

  const res = await GET(req());
  expect(res.status).toBe(200);
  expect(notifyFeedStale).not.toHaveBeenCalled();
  expect(clearAlerted).toHaveBeenCalledWith([99999999]);
});

test("no configured accounts is not an error, and sends nothing", async () => {
  accounts = [];
  const res = await GET(req());
  expect(res.status).toBe(200);
  expect(await res.json()).toMatchObject({ ok: true, checked: 0 });
  expect(notifyFeedStale).not.toHaveBeenCalled();
});
