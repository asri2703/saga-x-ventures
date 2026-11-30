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
 * A row that holds other places — Admin, with the desk's sections — opens
 * the same way one level in, and its own first row is the desk itself.
 * Sign out closes the list, because it is the way out of everything in it;
 * it appears only for a real session.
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

function Branch({
  item,
  base,
  isActive,
}: {
  item: NavItem & { items: NavItem[] };
  base: string;
  isActive: (href: string, exact?: boolean) => boolean;
}) {
  // Inside the desk the sections are already open: the list is where the
  // person is, not somewhere they have to ask for again on every page.
  const inside = item.items.some((child) => isActive(child.href, child.exact));
  const [open, setOpen] = useState(inside);
  return (
    <SidebarMenuSubItem>
      {/* A row of places, not a place: it opens the list. The desk itself is
          the first row inside, so nothing is a click further away. */}
      <SidebarMenuSubButton asChild isActive={inside && !open}>
        <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full">
          <item.icon />
          <span>{item.name}</span>
          <motion.span animate={{ rotate: open ? 180 : 0 }} className="ml-auto flex text-muted-foreground">
            <ChevronDown className="size-4" aria-hidden />
          </motion.span>
        </button>
      </SidebarMenuSubButton>
      <Fold open={open}>
        <SidebarMenuSub>
          {item.items.map((child) => (
            <Leaf key={child.name} item={child} base={base} isActive={isActive} />
          ))}
        </SidebarMenuSub>
      </Fold>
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
              {items.map((item) =>
                item.items ? (
                  <Branch key={item.name} item={{ ...item, items: item.items }} base={base} isActive={isActive} />
                ) : (
                  <Leaf key={item.name} item={item} base={base} isActive={isActive} />
                ),
              )}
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
