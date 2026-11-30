"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { hqBase } from "@/lib/hq";
import { requireAdmin } from "@/lib/hq-admin";
import { parseBrandForm } from "@/lib/brands/form";
import { createBrand, createKey, deleteBrand, readBrand, revokeKey, updateBrand } from "@/lib/brands/store";
import { brandSlug } from "@/lib/brands/types";

/** Brand and API key actions. Each checks the admin session itself. */

export type BrandState = { error: string | null; note?: string | null };
export type KeyState = { error: string | null; key?: string | null };

const text = (form: FormData, name: string) => {
  const v = form.get(name);
  return typeof v === "string" ? v.trim() : "";
};

const isId = (v: string) => /^[0-9a-f-]{36}$/i.test(v);

export async function createBrandAction(_prev: BrandState, form: FormData): Promise<BrandState> {
  await requireAdmin();
  const parsed = parseBrandForm(form);
  if (!parsed.ok) return { error: parsed.error };
  let id: string;
  try {
    id = await createBrand({ ...parsed.input, slug: brandSlug(parsed.input.name) });
  } catch (error) {
    console.error("brands: could not create", error);
    return { error: "Could not add the brand just now. Try again." };
  }
  revalidatePath("/apps/admin/brands");
  redirect(`${await hqBase()}/admin/brands/${id}`);
}

export async function saveBrandAction(_prev: BrandState, form: FormData): Promise<BrandState> {
  await requireAdmin();
  const id = text(form, "id");
  if (!isId(id)) return { error: "Something is missing. Reload the page." };
  const parsed = parseBrandForm(form);
  if (!parsed.ok) return { error: parsed.error };
  try {
    await updateBrand(id, parsed.input);
  } catch (error) {
    console.error("brands: could not save", error);
    return { error: "Could not save. Try again." };
  }
  revalidatePath("/apps/admin/brands");
  revalidatePath(`/apps/admin/brands/${id}`);
  return { error: null, note: "Saved" };
}

export async function createKeyAction(_prev: KeyState, form: FormData): Promise<KeyState> {
  await requireAdmin();
  const id = text(form, "brand_id");
  if (!isId(id) || !(await readBrand(id))) return { error: "That brand no longer exists." };
  try {
    const key = await createKey(id, text(form, "label").slice(0, 60) || null);
    revalidatePath(`/apps/admin/brands/${id}`);
    return { error: null, key };
  } catch (error) {
    console.error("brands: could not make a key", error);
    return { error: "Could not make a key just now. Try again." };
  }
}

export async function revokeKeyAction(form: FormData): Promise<void> {
  await requireAdmin();
  const keyId = text(form, "key_id");
  const brandId = text(form, "brand_id");
  if (!isId(keyId)) return;
  await revokeKey(keyId);
  revalidatePath(`/apps/admin/brands/${brandId}`);
}

export async function deleteBrandAction(form: FormData): Promise<void> {
  await requireAdmin();
  const id = text(form, "id");
  if (!isId(id)) return;
  await deleteBrand(id);
  revalidatePath("/apps/admin/brands");
  redirect(`${await hqBase()}/admin/brands`);
}
