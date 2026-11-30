"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft, ChevronRight, LogOut, Menu, type LucideIcon } from "lucide-react";
import { signOutAction } from "@/app/apps/admin/auth-actions";
import { MAIN, settingsFor, type NavItem } from "./hq-sidebar";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

/**
 * HQ's navigation on a phone: a floating bar at the foot of the screen with
 * the four places people go most, and Others for the rest. The sidebar takes
 * over from the md breakpoint up.
 *
 * Others opens a sheet from the foot of the screen rather than a menu: the
 * list is a row per place, thumb-high, reached where the thumb already is.
 * A place that holds other places — Admin, with the desk's sections — slides
 * the sheet one level in rather than growing the list, so the rows stay the
 * same size and the way back is one row at the top.
 */

type Tab = { name: string; href: string; icon: LucideIcon };

// Same places and names as the sidebar, so the two never drift apart. On the
// phone Overview, the home screen, sits in the middle under the thumb:
// Feeds, Economy, Overview, Smart Money, then Others at the far right.
const PHONE_ORDER = ["/terminal", "/macro", "", "/cot"];
const TABS: Tab[] = PHONE_ORDER.map((href) => MAIN.find((m) => m.href === href)).filter(
  (t): t is (typeof MAIN)[number] => Boolean(t),
);

/** One row of the sheet: an icon, where it goes, and a chevron saying so. */
function Row({
  icon: Icon,
  name,
  active = false,
  chevron = true,
}: {
  icon: LucideIcon;
  name: string;
  active?: boolean;
  chevron?: boolean;
}) {
  return (
    <span className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-[15px] transition-colors active:bg-foreground/5">
      <span
        className={cn(
          "grid size-9 shrink-0 place-items-center rounded-lg",
          active ? "bg-primary text-primary-foreground" : "bg-foreground/5 text-foreground/70",
        )}
      >
        <Icon className="size-[18px]" aria-hidden />
      </span>
      <span className={cn("min-w-0 truncate", active && "font-medium")}>{name}</span>
      {chevron ? <ChevronRight className="ml-auto size-4 shrink-0 text-foreground/35" aria-hidden /> : null}
    </span>
  );
}

export function TabIsland({
  base,
  admin = false,
  email = null,
}: {
  base: string;
  admin?: boolean;
  email?: string | null;
}) {
  const MORE: NavItem[] = settingsFor(admin);
  const pathname = usePathname();
  const here = pathname.replace(/\/$/, "") || "/";
  const isActive = (href: string, exact = false) => {
    const full = `${base}${href}` || "/";
    return here === full || (!exact && href !== "" && here.startsWith(`${full}/`));
  };
  const lit = (item: NavItem) => !item.soon && isActive(item.href, item.exact);
  const inside = (item: NavItem): boolean => (item.items ? item.items.some(lit) : lit(item));
  const moreActive = MORE.some(inside);

  const [open, setOpen] = useState(false);
  // Which level the sheet is showing: the list, or one row's own list.
  const [level, setLevel] = useState<NavItem | null>(null);
  const list = level?.items ?? MORE;

  function show(next: boolean) {
    setOpen(next);
    // A sheet left one level in would open there the next time, which is
    // never where the person meant to start. It opens at the top.
    if (!next) setLevel(null);
  }

  return (
    <nav
      aria-label="HQ"
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:hidden"
    >
      <ul className="hq-glass flex items-center gap-1 rounded-full p-1.5">
        {TABS.map((t) => {
          const active = isActive(t.href);
          return (
            <li key={t.name}>
              <Link
                href={`${base}${t.href}` || "/"}
                aria-current={active ? "page" : undefined}
                title={t.name}
                className={cn(
                  "grid size-11 place-items-center rounded-full transition-colors",
                  active ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/70 active:bg-foreground/10",
                )}
              >
                <t.icon className="size-5" aria-hidden />
                <span className="sr-only">{t.name}</span>
              </Link>
            </li>
          );
        })}
        <li>
          <Sheet open={open} onOpenChange={show}>
            <SheetTrigger
              className={cn(
                "grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring",
                moreActive ? "bg-primary text-primary-foreground shadow-sm" : "text-foreground/70",
              )}
              title="Others"
            >
              <Menu className="size-5" aria-hidden />
              <span className="sr-only">Others</span>
            </SheetTrigger>

            <SheetContent
              side="bottom"
              showCloseButton={false}
              className="hq gap-0 rounded-t-2xl border-border p-0 pb-[max(1rem,env(safe-area-inset-bottom))]"
            >
              {/* The grabber says the sheet is a sheet before anyone touches it. */}
              <span aria-hidden className="mx-auto mt-3 h-1.5 w-10 shrink-0 rounded-full bg-foreground/15" />
              <SheetTitle className="sr-only">{level ? level.name : "Others"}</SheetTitle>
              <SheetDescription className="sr-only">
                The rest of HQ, beyond the four places on the bar.
              </SheetDescription>

              <div className="flex flex-col p-2">
                {level ? (
                  <button
                    type="button"
                    onClick={() => setLevel(null)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-foreground/70 active:bg-foreground/5"
                  >
                    <ChevronLeft className="size-4" aria-hidden /> {level.name}
                  </button>
                ) : null}

                {list.map((item) => {
                  if (item.soon) {
                    return (
                      <span key={item.name} className="opacity-50">
                        <Row icon={item.icon} name={item.name} chevron={false} />
                      </span>
                    );
                  }
                  if (item.items) {
                    return (
                      <button key={item.name} type="button" onClick={() => setLevel(item)} className="text-left">
                        <Row icon={item.icon} name={item.name} active={inside(item)} />
                      </button>
                    );
                  }
                  return (
                    <SheetClose key={item.name} asChild>
                      <Link href={`${base}${item.href}`} aria-current={lit(item) ? "page" : undefined}>
                        <Row icon={item.icon} name={item.name} active={lit(item)} />
                      </Link>
                    </SheetClose>
                  );
                })}

                {/* The way out sits under the places, at the end of the first
                    list, and only for a real session. */}
                {admin && !level ? (
                  <form action={signOutAction} className="mt-1 border-t border-border/70 pt-1">
                    <button type="submit" className="w-full text-left">
                      <Row icon={LogOut} name="Sign out" chevron={false} />
                    </button>
                  </form>
                ) : null}
              </div>

              {email && !level ? (
                <p className="truncate px-5 pb-2 text-xs text-muted-foreground">Signed in as {email}</p>
              ) : null}
            </SheetContent>
          </Sheet>
        </li>
      </ul>
    </nav>
  );
}
