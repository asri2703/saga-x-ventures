"use client";

import { useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  ChevronRight,
  FileText,
  Gauge,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Newspaper,
  Rss,
  type LucideIcon,
} from "lucide-react";
import { signOutAction } from "@/app/apps/admin/auth-actions";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

type Item = { name: string; href: string; icon: LucideIcon };

const ITEMS: Item[] = [
  { name: "Overview", href: "/admin", icon: LayoutDashboard },
  { name: "Insights", href: "/admin/insights", icon: Newspaper },
  { name: "Articles", href: "/admin/articles", icon: FileText },
  { name: "Brands", href: "/admin/brands", icon: KeyRound },
  { name: "Usage", href: "/admin/usage", icon: Gauge },
  { name: "Sources", href: "/admin/sources", icon: Rss },
];

/**
 * The admin desk's sections, as one menu rather than a row of tabs.
 *
 * Six names side by side ran the width of the desk and still scrolled on a
 * phone, which spends the whole top of the page on places the person is not
 * going. A menu spends one button: the section they are in, open to the rest.
 *
 * The open menu is the list from the phone's own sheet — an icon, the name,
 * and a chevron saying it leads somewhere — so moving around the desk looks
 * the same on a laptop as it does in the hand.
 *
 * The island does not float over the page here: an admin page is a long form
 * and a bar pinned to the top takes the room a form needs. What is shared is
 * the look, not the position.
 */
export function AdminNav({ base }: { base: string }) {
  const here = usePathname().replace(/\/$/, "");
  const isHere = (href: string) => {
    const full = `${base}${href}`;
    return href === "/admin" ? here === full : here === full || here.startsWith(`${full}/`);
  };
  // The deepest match wins, so /admin/insights does not read as Overview.
  const current = [...ITEMS].reverse().find((item) => isHere(item.href)) ?? ITEMS[0];
  const signOut = useRef<HTMLFormElement>(null);

  return (
    <nav aria-label="Admin" className="flex w-full min-w-0">
      <form ref={signOut} action={signOutAction} className="hidden" />
      <DropdownMenu>
        <DropdownMenuTrigger
          className="hq-glass flex min-w-0 items-center gap-2 rounded-full py-1.5 pr-3 pl-1.5 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label={`Admin sections, now on ${current.name}`}
        >
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground">
            <current.icon className="size-4" aria-hidden />
          </span>
          <span className="truncate">{current.name}</span>
          <ChevronDown className="size-4 shrink-0 text-foreground/50" aria-hidden />
        </DropdownMenuTrigger>

        <DropdownMenuContent align="start" sideOffset={8} className="hq w-64">
          {ITEMS.map((item) => {
            const active = item.href === current.href;
            return (
              <DropdownMenuItem key={item.href} asChild className="gap-3 py-2.5">
                <Link href={`${base}${item.href}`} aria-current={active ? "page" : undefined}>
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-lg",
                      active ? "bg-primary text-primary-foreground" : "bg-foreground/5 text-foreground/70",
                    )}
                  >
                    <item.icon className="size-4" aria-hidden />
                  </span>
                  <span className={cn("truncate", active && "font-medium")}>{item.name}</span>
                  <ChevronRight className="ml-auto size-4 shrink-0 text-foreground/35" aria-hidden />
                </Link>
              </DropdownMenuItem>
            );
          })}

          <DropdownMenuSeparator />

          {/* The way out lives in the same list as the places to go, at the
              bottom where it is not reached for by accident. */}
          <DropdownMenuItem
            className="gap-3 py-2.5"
            onSelect={(event) => {
              // The menu unmounts the moment an item is chosen, which cancels
              // a form submitted from inside it. The form lives outside, and
              // the item asks it to submit rather than closing first.
              event.preventDefault();
              signOut.current?.requestSubmit();
            }}
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-foreground/5 text-foreground/70">
              <LogOut className="size-4" aria-hidden />
            </span>
            Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
