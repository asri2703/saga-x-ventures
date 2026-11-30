"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, MotionConfig, type Transition } from "motion/react";
import { ChevronDown, LogOut, Settings } from "lucide-react";
import { signOutAction } from "@/app/apps/admin/auth-actions";
import type { NavItem } from "./hq-sidebar";
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from "@/components/ui/sidebar";

/**
 * Settings at the foot of the sidebar. It looks like every other menu row
 * (same button, same sub-menu with its guide line) and opens with a spring
 * (after ui.watermelon.sh's animated accordion): the list grows to its own
 * height and the chevron turns. Folded to icons, the gear opens the sidebar
 * and the list. Motion follows the reader's reduced-motion setting.
 *
 * The admin desk's sections are not in here: for a signed-in admin they are
 * a group of their own further up the sidebar. Sign out closes this list,
 * because it is the way out of everything in it, and appears only for a real
 * session.
 */

const spring: Transition = { type: "spring", stiffness: 600, damping: 50, mass: 1 };

/** The list that grows to its own height, used at both levels. */
function Fold({ open, id, children }: { open: boolean; id?: string; children: React.ReactNode }) {
  return (
    <AnimatePresence initial={false}>
      {open ? (
        <motion.div
          id={id}
          key="list"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          className="overflow-hidden"
        >
          {children}
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}

function Leaf({
  item,
  base,
  isActive,
}: {
  item: NavItem;
  base: string;
  isActive: (href: string, exact?: boolean) => boolean;
}) {
  if (item.soon) {
    return (
      <SidebarMenuSubItem>
        <SidebarMenuSubButton aria-disabled className="pointer-events-none opacity-50">
          <item.icon />
          <span>{item.name}</span>
          <span className="ml-auto text-[11px]">Soon</span>
        </SidebarMenuSubButton>
      </SidebarMenuSubItem>
    );
  }
  const active = isActive(item.href, item.exact);
  return (
    <SidebarMenuSubItem>
      <SidebarMenuSubButton asChild isActive={active}>
        <Link href={`${base}${item.href}`} aria-current={active ? "page" : undefined}>
          <item.icon />
          <span>{item.name}</span>
        </Link>
      </SidebarMenuSubButton>
    </SidebarMenuSubItem>
  );
}

export function SettingsAccordion({
  items,
  base,
  isActive,
  admin = false,
}: {
  items: NavItem[];
  base: string;
  isActive: (href: string, exact?: boolean) => boolean;
  admin?: boolean;
}) {
  const here = items.some((i) => !i.soon && isActive(i.href));
  const [open, setOpenList] = useState(here);
  const { state, setOpen: setSidebarOpen } = useSidebar();
  const folded = state === "collapsed";
  const shown = open && !folded;

  function toggle() {
    if (folded) {
      setSidebarOpen(true);
      setOpenList(true);
      return;
    }
    setOpenList((o) => !o);
  }

  return (
    <MotionConfig transition={spring} reducedMotion="user">
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            onClick={toggle}
            tooltip="Settings"
            isActive={here && !shown}
            aria-expanded={shown}
            aria-controls="hq-settings-list"
          >
            <Settings />
            <span>Settings</span>
            <motion.span animate={{ rotate: shown ? 180 : 0 }} className="ml-auto flex text-muted-foreground">
              <ChevronDown className="size-4" aria-hidden />
            </motion.span>
          </SidebarMenuButton>

          <Fold open={shown} id="hq-settings-list">
            <SidebarMenuSub>
              {items.map((item) => (
                <Leaf key={item.name} item={item} base={base} isActive={isActive} />
              ))}
              {admin ? (
                <SidebarMenuSubItem>
                  <form action={signOutAction}>
                    <SidebarMenuSubButton asChild>
                      <button type="submit" className="w-full">
                        <LogOut />
                        <span>Sign out</span>
                      </button>
                    </SidebarMenuSubButton>
                  </form>
                </SidebarMenuSubItem>
              ) : null}
            </SidebarMenuSub>
          </Fold>
        </SidebarMenuItem>
      </SidebarMenu>
    </MotionConfig>
  );
}
