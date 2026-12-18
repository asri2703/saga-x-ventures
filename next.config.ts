import type { NextConfig } from "next";

/**
 * The five agency service pages and their index are gone with the pivot to
 * trading. The site is recent and lightly indexed, so these redirects are
 * cheap insurance rather than a rescue: any link still pointing at the old
 * offering lands on the homepage instead of a 404.
 */
const retiredServicePaths = [
  "/services",
  "/services/website-development",
  "/services/google-ads",
  "/services/social-media-ads",
  "/services/seo",
  "/services/system-development",
];

/**
 * apps.sagaxventures.com is where internal tools are previewed, starting with
 * Mastery Terminal. The subdomain is served by this same deployment: a request
 * to apps.<host>/terminal is answered by /apps/terminal, and the root by /apps. `apps.localhost`
 * does the same on a laptop (http://apps.localhost:3000), because browsers
 * resolve every *.localhost name to the machine itself.
 *
 * Framework assets under /_next and the API are left alone, so they keep
 * resolving as they do on the main domain.
 */
const APPS_HOST = "apps\\.(sagaxventures\\.com|localhost)";

/** The Supabase project's host, for article pictures served from its Storage. */
const SUPABASE_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").hostname;
  } catch {
    return "";
  }
})();

const nextConfig: NextConfig = {
  /* The social card's typeface (src/lib/social/card.tsx) is read from disk
     when a card is drawn, so it ships with the functions that publish. */
  outputFileTracingIncludes: {
    "/api/articles/**": ["./src/lib/social/fonts/**"],
    "/apps/admin/**": ["./src/lib/social/fonts/**"],
  },
  /* Photo uploads for articles and insights go through a server action.
     4 MB photos plus the form; Vercel functions take up to 4.5 MB. */
  experimental: {
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  /* Mastery Terminal's story photos are hotlinked from the libraries that
     supply them (Unsplash, Pexels, Wikimedia Commons), as their terms ask.
     Nothing else is loaded from another origin. */
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "images.unsplash.com" },
      { protocol: "https", hostname: "images.pexels.com" },
      { protocol: "https", hostname: "upload.wikimedia.org" },
      // Article illustrations, drawn by AI and kept in Supabase Storage.
      ...(SUPABASE_HOST
        ? [{ protocol: "https" as const, hostname: SUPABASE_HOST, pathname: "/storage/v1/object/public/article-images/**" }]
        : []),
    ],
  },
  async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/",
          has: [{ type: "host", value: APPS_HOST }],
          destination: "/apps",
        },
        {
          // Everything except framework assets, API routes, the icon, the
          // alerts service worker and paths that already carry /apps.
          source: "/:path((?!_next|api|apps|icon|favicon|hq-sw\\.js).+)",
          has: [{ type: "host", value: APPS_HOST }],
          destination: "/apps/:path",
        },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      ...retiredServicePaths.map((source) => ({
        source,
        destination: "/",
        permanent: true,
      })),
      /* The Mastery Signal page is gone; the product has a site of its own
         and the menu, the footer and the packages all point there now.
         Redirecting rather than deleting outright is what keeps an old
         link — a bookmark, a message, a crawler that saw it once — from
         landing on nothing. Permanent, so any standing the URL had moves
         across rather than being dropped.

         Not through /go: that route exists to count clicks this site sent,
         and a visitor arriving on a dead URL is not a click this site sent. */
      {
        source: "/mastery-signal",
        destination: "https://www.masterysignal.com/",
        permanent: true,
      },
      /* /about is gone. Who Asri is was never a page's worth on its own —
         it is the dark band on the homepage, which a reader reaches by
         scrolling rather than by leaving. The URL sat in the nav and the
         footer of every page for months, so links to it exist in messages
         and in whatever a crawler already saw. Permanent, so the standing
         it had moves to the homepage rather than being dropped. */
      {
        source: "/about",
        destination: "/",
        permanent: true,
      },
      /* /blog was labelled "Writing" and published nothing, because a post
         meant a markdown file in this repository and so a developer. The
         section is /learn now: guides written at the HQ desk, grouped by
         topic. No post was ever published there, so nothing is lost in the
         move — but the URL sat in the nav and the footer of every page, and
         links to it exist in messages and in whatever a crawler saw.
         Permanent, so what standing it had moves across. */
      {
        source: "/blog",
        destination: "/learn",
        permanent: true,
      },
      /* Any post URL a crawler recorded lands on the section rather than on
         nothing. There are no slugs to map one-to-one: the old section had
         no posts. */
      {
        source: "/blog/:slug",
        destination: "/learn",
        permanent: true,
      },
      /* Copytrade became PAMM in December 2026. The offering did not go
         away — the same trading, the same manager, the same share of the
         month's profit — so the old URL points at the new page rather than
         at the homepage: somebody who saved /copytrade was looking for
         exactly what /pamm now is. Permanent, so the page's standing moves
         with it. */
      {
        source: "/copytrade",
        destination: "/pamm",
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
