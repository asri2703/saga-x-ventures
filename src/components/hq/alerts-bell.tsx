"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { motion, MotionConfig } from "motion/react";
import { Bell, ChartLine, ChevronRight, Newspaper, Scale, type LucideIcon } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { badgeLabel, unreadCount } from "@/lib/alerts/badge";

/**
 * The bell in HQ's header and its list, as an activity card: a soft icon
 * tile and a title in the header, then one row per alert with its kind's
 * icon, title, a line of detail and the time, sliding in as the card opens.
 * The badge counts alerts sent since this browser last opened the list, up
 * to 99+. "Seen" is kept in this browser only (HQ has no accounts yet).
 */

export type BellAlert = { kind: string; ref: string; title: string; body: string; url: string | null; created_at: string };

const KEY = "hq-alerts-seen";
const EVENT = "hq-alerts-seen";
/** Rows shown in the card; the count still covers every alert the page was given. */
const SHOWN = 20;

const KIND: Record<string, { icon: LucideIcon; label: string }> = {
  news: { icon: Newspaper, label: "News" },
  cot: { icon: Scale, label: "Smart Money" },
  macro: { icon: ChartLine, label: "US data" },
};

function subscribe(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(EVENT, onChange);
  };
}

function seenSnapshot(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

function serverSnapshot(): null {
  return null;
}

function markSeen(): void {
  try {
    window.localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    // Private mode: the count simply stays.
  }
  window.dispatchEvent(new Event(EVENT));
}

function when(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "Asia/Kuala_Lumpur",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AlertsBell({ alerts, base }: { alerts: BellAlert[]; base: string }) {
  const seen = useSyncExternalStore(subscribe, seenSnapshot, serverSnapshot);
  const unread = seen === null ? 0 : unreadCount(alerts, seen);
  const badge = badgeLabel(unread);
  // What was new when the card opened; opening marks everything seen.
  const [newOnOpen, setNewOnOpen] = useState(0);

  function onOpenChange(open: boolean) {
    if (!open) return;
    setNewOnOpen(unread);
    markSeen();
  }

  return (
    <DropdownMenu onOpenChange={onOpenChange}>
      <DropdownMenuTrigger
        aria-label={badge ? `Alerts, ${badge} new` : "Alerts"}
        className="relative grid size-9 place-items-center rounded-lg text-foreground/80 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="size-5" aria-hidden />
        {badge ? (
          <span className="absolute -top-0.5 -right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-down px-1 text-[10px] leading-none font-semibold text-white tabular-nums ring-2 ring-background">
            {badge}
          </span>
        ) : null}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="hq hq-activity w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-[20px] border-2 p-0"
      >
        <MotionConfig transition={{ type: "spring", bounce: 0, duration: 0.6 }} reducedMotion="user">
          <div className="flex items-center gap-3 px-4 py-3.5">
            <motion.div
              initial={{ width: 48, height: 48 }}
              animate={{ width: 40, height: 40 }}
              className="hq-tile relative grid shrink-0 place-items-center rounded-xl"
            >
              <motion.span initial={{ scale: 1 }} animate={{ scale: 0.85 }} className="grid place-items-center">
                <Bell className="size-5 text-foreground/70" aria-hidden />
              </motion.span>
            </motion.div>
            <div className="flex min-w-0 flex-1 flex-col">
              <p className="truncate text-[16px] font-bold tracking-tight">Alerts</p>
              <p className="truncate text-[13px] text-muted-foreground">
                {alerts.length === 0
                  ? "Nothing sent yet"
                  : newOnOpen
                    ? `${badgeLabel(newOnOpen)} new since you last looked`
                    : "You're up to date"}
              </p>
            </div>
            <DropdownMenuItem asChild>
              <Link
                href={`${base}/alerts`}
                aria-label="Alert settings"
                className="hq-chip grid size-7 shrink-0 place-items-center rounded-full p-0 text-white"
              >
                <ChevronRight className="size-4" aria-hidden />
              </Link>
            </DropdownMenuItem>
          </div>

          <div className="max-h-[min(26rem,60vh)] overflow-y-auto border-t-2 border-border py-2">
            {alerts.length === 0 ? (
              <p className="px-4 py-6 text-center text-sm text-muted-foreground">
                High-impact news, COT releases and US data land here as they are sent.
              </p>
            ) : (
              alerts.slice(0, SHOWN).map((a, i) => {
                const kind = KIND[a.kind] ?? { icon: Bell, label: "Alert" };
                const fresh = i < newOnOpen;
                return (
                  <DropdownMenuItem key={`${a.kind}:${a.ref}`} asChild className="rounded-none p-0">
                    <Link href={`${base}${a.url ?? ""}` || "/"}>
                      <motion.div
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: Math.min(i, 8) * 0.03 }}
                        className="flex w-full items-center gap-3 px-4 py-2.5"
                      >
                        <span className="hq-tile relative grid size-10 shrink-0 place-items-center rounded-xl text-muted-foreground">
                          <kind.icon className="size-[18px]" aria-hidden />
                          {fresh ? (
                            <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-down ring-2 ring-[var(--hq-card)]" aria-label="New" />
                          ) : null}
                        </span>
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="truncate text-[14px] leading-tight font-bold">{a.title}</span>
                          <span className="truncate text-[13px] text-muted-foreground">{a.body}</span>
                        </span>
                        <span className="self-start pt-0.5 text-[11px] whitespace-nowrap text-muted-foreground">
                          {when(a.created_at)}
                        </span>
                      </motion.div>
                    </Link>
                  </DropdownMenuItem>
                );
              })
            )}
          </div>

          {alerts.length > SHOWN ? (
            <p className="border-t border-border px-4 py-2 text-center text-[11px] text-muted-foreground">
              Showing the latest {SHOWN} of {alerts.length >= 100 ? "100+" : alerts.length}
            </p>
          ) : null}
        </MotionConfig>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
