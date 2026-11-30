import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminKeyForm, AdminLoginForm } from "@/components/hq/admin-login-form";
import { PageHead } from "@/components/hq/page-head";
import { hqBase } from "@/lib/hq";
import { adminConfigured, isAdmin } from "@/lib/hq-admin";

/** The way into the admin desk: a code by email, or the admin key as a fallback. */

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default async function AdminLoginPage() {
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (admin) redirect(`${base}/admin`);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-md flex-col gap-6">
      <PageHead title="Admin sign in" dek="Insights, articles, brands and API keys. We email you a six-digit code." />
      {adminConfigured() ? (
        <>
          <AdminLoginForm />
          <AdminKeyForm />
        </>
      ) : (
        <p className="rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
          The admin desk is off until HQ_ADMIN_KEY (at least 16 characters) and HQ_ADMIN_EMAIL are set on the server.
        </p>
      )}
    </div>
  );
}
