"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOutAction } from "@/app/apps/admin/auth-actions";
import { cn } from "@/lib/utils";

const ITEMS = [
  { name: "Overview", href: "/admin" },
  { name: "Insights", href: "/admin/insights" },
  { name: "Articles", href: "/admin/articles" },
  { name: "Brands", href: "/admin/brands" },
  { name: "Usage", href: "/admin/usage" },
  { name: "Sources", href: "/admin/sources" },
];

/** The admin desk's own row of sections, with sign out at the end. */
export function AdminNav({ base }: { base: string }) {
  const here = usePathname().replace(/\/$/, "");
  return (
    <nav aria-label="Admin" className="mx-auto flex w-full max-w-5xl min-w-0 items-center gap-2 border-b border-border pb-2">
      <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none]">
        {ITEMS.map((item) => {
          const href = `${base}${item.href}`;
          const active = item.href === "/admin" ? here === href : here === href || here.startsWith(`${href}/`);
          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.name}
            </Link>
          );
        })}
      </div>
      <form action={signOutAction} className="shrink-0">
        <button type="submit" className="rounded-lg px-2.5 py-1.5 text-sm text-muted-foreground hover:text-foreground">
          Sign out
        </button>
      </form>
    </nav>
  );
}
