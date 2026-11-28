"use client";

import { useEffect, useRef, useState } from "react";
import { THEME_EVENT, type HqTheme } from "@/lib/hq-theme";

/**
 * Any of TradingView's free embed widgets, in HQ's light or dark mode. The
 * widget runs in TradingView's own iframe; `config` is passed through as
 * their docs describe, with colorTheme set from HQ's switch. Rebuilt when
 * the config or the mode changes. The credit link their terms ask for is
 * the caller's to show.
 */
export function TradingViewEmbed({
  widget,
  config,
  className,
}: {
  /** The script's name, e.g. "market-quotes" for embed-widget-market-quotes.js. */
  widget: string;
  config: Record<string, unknown>;
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [theme, setTheme] = useState<HqTheme | null>(null);
  const settings = JSON.stringify(config);

  useEffect(() => {
    const dark = host.current?.closest(".hq-root")?.classList.contains("hq-dark");
    setTheme(dark ? "dark" : "light");
    const follow = (e: Event) => setTheme((e as CustomEvent<HqTheme>).detail);
    window.addEventListener(THEME_EVENT, follow);
    return () => window.removeEventListener(THEME_EVENT, follow);
  }, []);

  useEffect(() => {
    const el = host.current;
    if (!el || !theme) return;
    el.innerHTML = "";
    const inner = document.createElement("div");
    inner.className = "tradingview-widget-container__widget h-full";
    el.appendChild(inner);
    const script = document.createElement("script");
    script.src = `https://s3.tradingview.com/external-embedding/embed-widget-${widget}.js`;
    script.async = true;
    script.type = "text/javascript";
    script.innerHTML = JSON.stringify({ ...JSON.parse(settings), colorTheme: theme, isTransparent: true, locale: "en" });
    el.appendChild(script);
    return () => {
      el.innerHTML = "";
    };
  }, [widget, settings, theme]);

  return <div ref={host} className={`tradingview-widget-container ${className ?? ""}`} />;
}
