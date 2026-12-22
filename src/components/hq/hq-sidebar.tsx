"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ChartLine,
  FileText,
  Gauge,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  LogIn,
  Newspaper,
  Rss,
  Scale,
  Share2,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import { SettingsAccordion } from "./settings-accordion";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";

export type NavItem = {
  name: string;
  href: string;
  icon: LucideIcon;
  soon?: boolean;
  /** Lit only on its own path: a desk home is not lit by every room in it. */
  exact?: boolean;
  /** A place that holds other places: the row opens the list instead of going anywhere. */
  items?: NavItem[];
};

/**
 * `href` is the path under /apps. On apps.sagaxventures.com the host rewrite
 * serves it without the prefix, so `base` is "" there and "/apps" on the main
 * domain; the layout works that out from the request host.
 *
 * The four main places sit at the top. Alert choices and the way into the
 * admin desk (insights, articles, brands, API keys, sources) fold under
 * Settings at the very bottom. New alerts arrive on the bell.
 */
export const MAIN: NavItem[] = [
  { name: "Overview", href: "", icon: LayoutDashboard },
  { name: "Feeds", href: "/terminal", icon: Newspaper },
  { name: "Economy", href: "/macro", icon: ChartLine },
  { name: "Smart Money", href: "/cot", icon: Scale },
];

/**
 * The admin desk's own sections. They used to be a row of tabs on the desk
 * itself, which spent the top of every admin page on places the person is not
 * going. They belong with the rest of HQ's navigation: a group of their own in
 * the sidebar for the signed-in admin, and one level inside Others on a phone.
 */
export const ADMIN_SECTIONS: NavItem[] = [
  // The desk's home wears the admin mark, not the terminal's own Overview
  // icon: folded to icons the two sit in the same column.
  { name: "Overview", href: "/admin", icon: ShieldCheck, exact: true },
  { name: "Insights", href: "/admin/insights", icon: Sparkles },
  { name: "Articles", href: "/admin/articles", icon: FileText },
  // Education sits after the two daily products because it is written
  // occasionally, not every morning.
  { name: "Education", href: "/admin/education", icon: GraduationCap },
  { name: "Social", href: "/admin/social", icon: Share2 },
  { name: "Brands", href: "/admin/brands", icon: KeyRound },
  { name: "Usage", href: "/admin/usage", icon: Gauge },
  { name: "Sources", href: "/admin/sources", icon: Rss },
];

/**
 * Settings, with the admin desk for the signed-in admin and its sign-in for
 * everyone else. Nothing of the desk shows until the session is real: before
 * that there is one row, the way in.
 */
export function settingsFor(admin: boolean): NavItem[] {
  return [
    { name: "Alerts", href: "/alerts", icon: Bell },
    admin
      ? { name: "Admin", href: "/admin", icon: ShieldCheck, items: ADMIN_SECTIONS }
      : { name: "Admin sign in", href: "/admin/login", icon: LogIn },
  ];
}

export function HqSidebar({ base, admin = false }: { base: string; admin?: boolean }) {
  const pathname = usePathname();
  const here = pathname.replace(/\/$/, "") || "/";
  const isActive = (path: string, exact = false) => {
    const href = `${base}${path}` || "/";
    // A section stays lit on its own sub-pages (a story, a series), unless it
    // is a home that other sections live under.
    return here === href || (!exact && path !== "" && here.startsWith(`${href}/`));
  };

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="h-16 flex-row items-center gap-2.5 px-4 group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
          SX
        </span>
        <span className="truncate font-semibold group-data-[collapsible=icon]:hidden">Saga X HQ</span>
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupLabel>Mastery Terminal</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {MAIN.map((item) => {
                const active = isActive(item.href);
                return (
                  <SidebarMenuItem key={item.name}>
                    <SidebarMenuButton asChild isActive={active} tooltip={item.name}>
                      <Link href={`${base}${item.href}` || "/"} aria-current={active ? "page" : undefined}>
                        <item.icon />
                        <span>{item.name}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {/* The desk's own sections, as a group beside the terminal's rather
            than folded away under Settings: once the admin is signed in this
            is where the work is, and a rule and a name are enough to say the
            places below it are a different job. Nothing of it exists for a
            visitor. */}
        {admin ? (
          <SidebarGroup className="border-t border-sidebar-border pt-3">
            <SidebarGroupLabel>Admin</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {ADMIN_SECTIONS.map((item) => {
                  const active = isActive(item.href, item.exact);
                  return (
                    <SidebarMenuItem key={item.name}>
                      <SidebarMenuButton asChild isActive={active} tooltip={item.name}>
                        <Link href={`${base}${item.href}`} aria-current={active ? "page" : undefined}>
                          <item.icon />
                          <span>{item.name}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ) : null}
      </SidebarContent>

      <SidebarFooter className="gap-3 px-4 pb-4 group-data-[collapsible=icon]:px-2">
        <SettingsAccordion
          items={settingsFor(admin).filter((item) => !item.items)}
          base={base}
          isActive={isActive}
          admin={admin}
        />
        <p className="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
          Internal preview. Not linked from the public site.
        </p>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
