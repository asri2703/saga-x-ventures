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

/**
 * The admin desk's own sections, as the same floating island the phone's
 * navigation uses at the foot of the screen.
 *
 * It was a row of pills on a hairline rule, which is a different object
 * from the island below it and read as part of the page rather than as a
 * way out of it. One shape for navigation, wherever it sits.
 *
 * The island does not float over the page here: this row scrolls away
 * with the desk, because an admin page is a long form and a bar pinned to
 * the top would eat the room a form needs. It is the look that is shared,
 * not the position.
 *
 * Sign out sits inside the island behind a divider. It is not a section,
 * and a pill of its own in the same row would read as one.
 */
export function AdminNav({ base }: { base: string }) {
  const here = usePathname().replace(/\/$/, "");
  return (
    <nav aria-label="Admin" className="mx-auto flex w-full max-w-5xl min-w-0 justify-center">
      <div className="hq-glass flex min-w-0 max-w-full items-center gap-1 rounded-full p-1.5">
        {/* The sections scroll under the thumb when they outgrow a phone;
            the scrollbar is hidden because a bar across the island's foot
            cuts the shape in half. */}
        <div className="flex min-w-0 gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ITEMS.map((item) => {
            const href = `${base}${item.href}`;
            const active = item.href === "/admin" ? here === href : here === href || here.startsWith(`${href}/`);
            return (
              <Link
                key={item.href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-foreground/70 hover:bg-foreground/5 hover:text-foreground",
                )}
              >
                {item.name}
              </Link>
            );
          })}
        </div>

        <span aria-hidden className="h-5 w-px shrink-0 bg-foreground/10" />

        <form action={signOutAction} className="shrink-0">
          <button
            type="submit"
            className="rounded-full px-3 py-1.5 text-sm font-medium text-foreground/70 transition-colors hover:bg-foreground/5 hover:text-foreground"
          >
            Sign out
          </button>
        </form>
      </div>
    </nav>
  );
}
