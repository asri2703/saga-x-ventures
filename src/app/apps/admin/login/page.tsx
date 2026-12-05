import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminLoginForm } from "@/components/hq/admin-login-form";
import { hqBase } from "@/lib/hq";
import { adminConfigured, isAdmin } from "@/lib/hq-admin";

/**
 * The way into the admin desk: a code by email, or the admin key as a
 * fallback inside the same card.
 *
 * One card, centred, and nothing else on the screen. Every other page here
 * is a desk with a heading and sections; this one asks for a single thing,
 * and a page head above a form would only repeat what the card already
 * says.
 */

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Admin sign in",
  robots: { index: false, follow: false },
};

export default async function AdminLoginPage() {
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (admin) redirect(`${base}/admin`);
  return (
    <div className="flex w-full min-w-0 flex-1 items-center justify-center py-8 sm:py-14">
      {adminConfigured() ? (
        <AdminLoginForm />
      ) : (
        <p className="w-full max-w-md rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          The admin desk is off until HQ_ADMIN_KEY (at least 16 characters) and
          HQ_ADMIN_EMAIL are set on the server.
        </p>
      )}
    </div>
  );
}
