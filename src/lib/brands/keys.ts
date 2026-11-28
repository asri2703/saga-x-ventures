import { createHash, randomBytes } from "node:crypto";

/**
 * API keys for brands: "sgx_" and 32 random bytes in base64url. Only the
 * SHA-256 of a key is stored, with its first characters to tell keys apart,
 * so a database leak gives nobody a working key. The key itself is shown to
 * Asri once, when it is made.
 */

export const KEY_PREFIX = "sgx_";

export function hashKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function makeApiKey(): { key: string; prefix: string; hash: string } {
  const key = `${KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { key, prefix: key.slice(0, 12), hash: hashKey(key) };
}

/** The key from "Authorization: Bearer sgx_...", or null. */
export function bearerKey(header: string | null): string | null {
  const m = /^Bearer\s+(\S+)$/i.exec(header?.trim() ?? "");
  const key = m?.[1] ?? "";
  return key.startsWith(KEY_PREFIX) && key.length >= 40 && key.length <= 80 ? key : null;
}
