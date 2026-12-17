import { authorised, feedConfig } from "@/lib/record-feed";
import { parsePrices, storePrices } from "@/lib/prices/gold";

/**
 * Where mt5/SagaGoldPrices.mq5 posts gold's 15-minute closes, for the
 * charts on articles. Same secret as the record reporter, because it runs in
 * the same terminal. Status codes are for the EA's journal.
 */

export async function POST(request: Request): Promise<Response> {
  const config = feedConfig();
  if (!config) return Response.json({ error: "Price feed is not configured" }, { status: 503 });
  if (!authorised(request.headers.get("authorization"), config.secret)) {
    return Response.json({ error: "Unauthorised" }, { status: 401 });
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Expected JSON" }, { status: 400 });
  }
  const parsed = parsePrices(body);
  if (!parsed.ok) return Response.json({ error: `Invalid ${parsed.reason}` }, { status: 400 });
  try {
    await storePrices(parsed.report);
  } catch (error) {
    console.error("prices: could not store", JSON.stringify(error));
    return Response.json({ error: "Could not store" }, { status: 500 });
  }
  return Response.json({ stored: parsed.report.bars.length });
}
