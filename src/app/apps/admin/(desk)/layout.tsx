import { redirect } from "next/navigation";
import { AdminNav } from "@/components/hq/admin-nav";
import { hqBase } from "@/lib/hq";
import { isAdmin } from "@/lib/hq-admin";

/**
 * Every admin page sits behind this check. Pages and actions check again on
 * their own: a layout is not re-run on every navigation, and an action can be
 * called without the page.
 */
export default async function AdminDeskLayout({ children }: { children: React.ReactNode }) {
  const [base, admin] = await Promise.all([hqBase(), isAdmin()]);
  if (!admin) redirect(`${base}/admin/login`);
  return (
    <div className="flex w-full min-w-0 flex-col gap-6">
      <AdminNav base={base} />
      {children}
    </div>
  );
}
