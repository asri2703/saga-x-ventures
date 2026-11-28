"use client";

import { useState } from "react";
import Link from "next/link";
import { motion, MotionConfig } from "motion/react";
import { ChevronRight } from "lucide-react";
import { COT_MARKETS } from "@/lib/cot/markets";
import { CHART_SYMBOL, PLAIN_NAME } from "@/lib/terminal/direction";
import { cn } from "@/lib/utils";
import { InstrumentIcon } from "./instrument-icon";
import { TradingViewEmbed } from "./tradingview-embed";
import { TradingViewMini } from "./tradingview-mini";

/**
 * The overview's markets card: a price chart for the picked instrument
 * (gold first) beside live quotes for gold, the dollar index and the seven
 * majors. Prices and charts are TradingView's free widgets, credited.
 */

const INSTRUMENTS = ["XAUUSD", "DXY", "EURUSD", "GBPUSD", "USDJPY", "USDCHF", "AUDUSD", "USDCAD", "NZDUSD"] as const;

const RANGES = [
  { id: "1D", label: "1D" },
  { id: "1M", label: "1M" },
  { id: "3M", label: "3M" },
  { id: "12M", label: "1Y" },
] as const;

const QUOTES = {
  width: "100%",
  height: "100%",
  showSymbolLogo: true,
  symbolsGroups: [
    {
      name: "Gold and FX",
      symbols: INSTRUMENTS.map((s) => ({ name: CHART_SYMBOL[s], displayName: s === "XAUUSD" ? "Gold" : s === "DXY" ? "Dollar index" : s })),
    },
  ],
};

export function MarketsCard({ base, today }: { base: string; today: string }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("1D");
  const [picked, setPicked] = useState<(typeof INSTRUMENTS)[number]>("XAUUSD");
  const cot = COT_MARKETS.find((m) => m.symbol === picked);

  return (
    <MotionConfig reducedMotion="user">
      <section aria-labelledby="markets-title" className="overflow-hidden rounded-3xl border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-5">
          <h2 id="markets-title" className="flex items-baseline gap-2">
            <span className="font-news text-lg font-semibold">Markets</span>
            <span className="text-xs text-muted-foreground">{today}</span>
          </h2>
          <div role="tablist" aria-label="Chart range" className="flex items-center gap-1 text-xs font-semibold">
            {RANGES.map((r) => (
              <button
                key={r.id}
                role="tab"
                aria-selected={range === r.id}
                onClick={() => setRange(r.id)}
                className={cn(
                  "relative rounded-md px-2.5 py-1.5 transition-colors",
                  range === r.id ? "text-highlight-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {range === r.id ? (
                  <motion.span
                    layoutId="markets-range"
                    className="absolute inset-0 rounded-md border border-highlight-border bg-highlight"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.6 }}
                  />
                ) : null}
                <span className="relative">{r.label}</span>
              </button>
            ))}
          </div>
        </header>

        <div className="grid border-t border-border lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="flex min-w-0 flex-col gap-3 bg-muted/40 p-4 sm:p-5 lg:border-r lg:border-border">
            <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label="Chart instrument">
              {INSTRUMENTS.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={picked === s}
                  onClick={() => setPicked(s)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                    picked === s
                      ? "border-highlight-border bg-highlight text-highlight-foreground"
                      : "border-border text-muted-foreground hover:text-foreground",
                  )}
                >
                  <InstrumentIcon symbol={s} />
                  {s}
                </button>
              ))}
            </div>
            <p className="text-sm">
              <span className="font-semibold">{picked}</span>{" "}
              <span className="text-muted-foreground">{PLAIN_NAME[picked]}</span>
            </p>
            <div className="min-h-64 flex-1">
              <TradingViewMini symbol={CHART_SYMBOL[picked]} range={range} />
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-link">
              <Link href={`${base}/terminal?asset=${picked}`} className="inline-flex items-center hover:underline">
                {picked} in Feeds <ChevronRight className="size-4" aria-hidden />
              </Link>
              {cot ? (
                <Link href={`${base}/cot/${cot.slug}`} className="inline-flex items-center hover:underline">
                  Smart Money <ChevronRight className="size-4" aria-hidden />
                </Link>
              ) : null}
            </div>
          </div>

          <div className="flex min-w-0 flex-col">
            <TradingViewEmbed widget="market-quotes" config={QUOTES} className="h-[470px]" />
            <a
              href="https://www.tradingview.com/"
              rel="noopener nofollow"
              target="_blank"
              className="border-t border-border px-4 py-2 text-[11px] text-muted-foreground hover:text-foreground sm:px-5"
            >
              Live quotes by TradingView
            </a>
          </div>
        </div>
      </section>
    </MotionConfig>
  );
}
