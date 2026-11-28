/*
 * From Uiverse.io by andrew-demchenk0 - https://uiverse.io/andrew-demchenk0/honest-stingray-90
 * MIT License, Copyright (c) andrew-demchenk0 (A)
 *
 * HQ's light/dark switch, in the header: a sun on the right by day, a moon
 * on the left by night, the knob covering the other. The look and motion
 * are the original's, scaled to three quarters so it sits in the header
 * (styles in globals.css under .hq-theme-switch). Flipping it stores the
 * choice in a cookie for the server's next render and applies it now, to
 * the HQ wrapper and to <html> so menus that open in portals follow too.
 */
"use client";

import { useEffect, useState } from "react";
import { THEME_COOKIE, THEME_EVENT, type HqTheme } from "@/lib/hq-theme";

function apply(theme: HqTheme) {
  document.documentElement.dataset.hqTheme = theme;
  document.querySelectorAll(".hq-root").forEach((el) => el.classList.toggle("hq-dark", theme === "dark"));
  window.dispatchEvent(new CustomEvent(THEME_EVENT, { detail: theme }));
}

export function ThemeSwitch({ initial }: { initial: HqTheme }) {
  const [theme, setTheme] = useState<HqTheme>(initial);

  // Portals render outside the wrapper, so mirror the server's choice on <html> once loaded.
  useEffect(() => {
    document.documentElement.dataset.hqTheme = initial;
  }, [initial]);

  function change(dark: boolean) {
    const next: HqTheme = dark ? "dark" : "light";
    setTheme(next);
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
    apply(next);
  }

  return (
    <label className="hq-theme-switch" title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}>
      <span className="hq-theme-sun" aria-hidden>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
          <g fill="#ffd43b">
            <circle r="5" cy="12" cx="12" />
            <path d="m21 13h-1a1 1 0 0 1 0-2h1a1 1 0 0 1 0 2zm-17 0h-1a1 1 0 0 1 0-2h1a1 1 0 0 1 0 2zm13.66-5.66a1 1 0 0 1 -.66-.29 1 1 0 0 1 0-1.41l.71-.71a1 1 0 1 1 1.41 1.41l-.71.71a1 1 0 0 1 -.75.29zm-12.02 12.02a1 1 0 0 1 -.71-.29 1 1 0 0 1 0-1.41l.71-.66a1 1 0 0 1 1.41 1.41l-.71.71a1 1 0 0 1 -.7.24zm6.36-14.36a1 1 0 0 1 -1-1v-1a1 1 0 0 1 2 0v1a1 1 0 0 1 -1 1zm0 17a1 1 0 0 1 -1-1v-1a1 1 0 0 1 2 0v1a1 1 0 0 1 -1 1zm-5.66-14.66a1 1 0 0 1 -.7-.29l-.71-.71a1 1 0 0 1 1.41-1.41l.71.71a1 1 0 0 1 0 1.41 1 1 0 0 1 -.71.29zm12.02 12.02a1 1 0 0 1 -.7-.29l-.66-.71a1 1 0 0 1 1.36-1.36l.71.71a1 1 0 0 1 0 1.41 1 1 0 0 1 -.71.24z" />
          </g>
        </svg>
      </span>
      <span className="hq-theme-moon" aria-hidden>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 512">
          <path d="m223.5 32c-123.5 0-223.5 100.3-223.5 224s100 224 223.5 224c60.6 0 115.5-24.2 155.8-63.4 5-4.9 6.3-12.5 3.1-18.7s-10.1-9.7-17-8.5c-9.8 1.7-19.8 2.6-30.1 2.6-96.9 0-175.5-78.8-175.5-176 0-65.8 36-123.1 89.3-153.3 6.1-3.5 9.2-10.5 7.7-17.3s-7.3-11.9-14.3-12.5c-6.3-.5-12.6-.8-19-.8z" />
        </svg>
      </span>
      <input
        type="checkbox"
        className="hq-theme-input"
        checked={theme === "dark"}
        onChange={(e) => change(e.target.checked)}
        aria-label="Dark mode"
      />
      <span className="hq-theme-slider" />
    </label>
  );
}
