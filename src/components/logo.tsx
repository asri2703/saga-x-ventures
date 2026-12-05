import type { CSSProperties } from "react";

/**
 * Brand marks, cut from the logo Asri supplied in December 2026.
 *
 * Rendered with a CSS mask rather than <img> or inlined markup, which buys
 * two things: the file stays separately cacheable instead of riding on every
 * page, and the colour comes from `currentColor` — so one asset is ink on
 * the paper header and paper on a pine band. A mask reads only the alpha
 * channel, which is why these are the transparent artwork and not the
 * black-on-white and white-on-black pair: the colour is the page's to decide.
 *
 *   /logo-mark.png  the X alone — here, and the favicon is built from it
 *   /logo-full.png  the X with the saga wordmark
 */

function maskStyle(src: string): CSSProperties {
  return {
    WebkitMaskImage: `url(${src})`,
    maskImage: `url(${src})`,
    WebkitMaskSize: "contain",
    maskSize: "contain",
    WebkitMaskRepeat: "no-repeat",
    maskRepeat: "no-repeat",
    WebkitMaskPosition: "center",
    maskPosition: "center",
  };
}

/**
 * The X mark on its own. Square, so it pairs cleanly with wordmark text.
 *
 * Decorative by default: everywhere we use it, the brand name is either
 * beside it as text or on the wrapping link's aria-label, so announcing it
 * again would just make screen readers repeat themselves.
 */
export function Logo({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={`block shrink-0 bg-current ${className}`}
      style={maskStyle("/logo-mark.png")}
    />
  );
}

/**
 * The full lockup, X and wordmark. Aspect ratio is 1725:1374 (1.26:1), so
 * size it by width and let the height follow.
 */
export function LogoFull({ className = "h-10 w-16" }: { className?: string }) {
  return (
    <span
      role="img"
      aria-label="Saga X Ventures"
      className={`block shrink-0 bg-current ${className}`}
      style={maskStyle("/logo-full.png")}
    />
  );
}
