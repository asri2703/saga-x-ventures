import { serviceClient } from "@/lib/supabase";
import { hashKey, makeApiKey } from "./keys";
import type { Brand, BrandKey } from "./types";

const BRAND_COLUMNS =
  "id, name, slug, contact_email, website, languages, features, active, expires_on, rate_per_minute, notes, created_at, updated_at";
const KEY_COLUMNS = "id, brand_id, label, prefix, created_at, last_used_at, revoked_at";

export async function listBrands(): Promise<Brand[]> {
  const { data, error } = await serviceClient().from("brands").select(BRAND_COLUMNS).order("name");
  if (error) throw error;
  return (data ?? []) as Brand[];
}

export async function readBrand(id: string): Promise<Brand | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await serviceClient().from("brands").select(BRAND_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Brand | null) ?? null;
}

export type BrandInput = Pick<
  Brand,
  "name" | "contact_email" | "website" | "languages" | "features" | "active" | "expires_on" | "rate_per_minute" | "notes"
>;

export async function createBrand(input: BrandInput & { slug: string }): Promise<string> {
  const db = serviceClient();
  // A slug already taken gets a short suffix rather than an error.
  let slug = input.slug;
  for (let i = 2; i < 50; i += 1) {
    const { data } = await db.from("brands").select("id").eq("slug", slug).maybeSingle();
    if (!data) break;
    slug = `${input.slug}-${i}`;
  }
  const { data, error } = await db.from("brands").insert({ ...input, slug }).select("id").single();
  if (error) throw error;
  return data.id as string;
}

export async function updateBrand(id: string, input: BrandInput): Promise<void> {
  const { error } = await serviceClient()
    .from("brands")
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteBrand(id: string): Promise<void> {
  const { error } = await serviceClient().from("brands").delete().eq("id", id);
  if (error) throw error;
}

export async function listKeys(brandId?: string): Promise<BrandKey[]> {
  let query = serviceClient().from("brand_keys").select(KEY_COLUMNS).order("created_at", { ascending: false });
  if (brandId) query = query.eq("brand_id", brandId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as BrandKey[];
}

/** Makes a key and returns it in full: the only time it is ever seen. */
export async function createKey(brandId: string, label: string | null): Promise<string> {
  const { key, prefix, hash } = makeApiKey();
  const { error } = await serviceClient().from("brand_keys").insert({ brand_id: brandId, label, prefix, key_hash: hash });
  if (error) throw error;
  return key;
}

export async function revokeKey(id: string): Promise<void> {
  const { error } = await serviceClient()
    .from("brand_keys")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", id)
    .is("revoked_at", null);
  if (error) throw error;
}

/** The brand behind a key, when the key exists and is not revoked. */
export async function brandForKey(key: string): Promise<{ brand: Brand; keyId: string; lastUsedAt: string | null } | null> {
  const db = serviceClient();
  const { data: k, error } = await db
    .from("brand_keys")
    .select("id, brand_id, last_used_at, revoked_at")
    .eq("key_hash", hashKey(key))
    .maybeSingle();
  if (error) throw error;
  if (!k || k.revoked_at) return null;
  const brand = await readBrand(k.brand_id as string);
  return brand ? { brand, keyId: k.id as string, lastUsedAt: (k.last_used_at as string | null) ?? null } : null;
}

export async function touchKey(id: string): Promise<void> {
  await serviceClient().from("brand_keys").update({ last_used_at: new Date().toISOString() }).eq("id", id);
}

/** Counts a call and returns this minute's count for the brand. */
export async function countCall(brandId: string, endpoint: string): Promise<number> {
  const { data, error } = await serviceClient().rpc("api_hit", { p_brand: brandId, p_endpoint: endpoint });
  if (error) throw error;
  return Number(data ?? 0);
}

export type UsageRow = { brand_id: string; day: string; endpoint: string; calls: number };

export async function readUsage(sinceDay: string, brandId?: string): Promise<UsageRow[]> {
  let query = serviceClient()
    .from("api_usage")
    .select("brand_id, day, endpoint, calls")
    .gte("day", sinceDay)
    .order("day", { ascending: false })
    .limit(5000);
  if (brandId) query = query.eq("brand_id", brandId);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []) as UsageRow[];
}
