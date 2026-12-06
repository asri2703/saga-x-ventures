import type { MetadataRoute } from "next";
import { listGuides } from "@/lib/education/store";
import { site } from "@/lib/site";

/**
 * Generated at /sitemap.xml. Submit this URL in Search Console after launch.
 *
 * `/go/*` is deliberately absent: those are logged redirects, not pages, and
 * offering them to a crawler would both waste crawl budget and inflate the
 * click counts they exist to measure.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const updated = new Date();
  const guides = await listGuides({ publishedOnly: true, limit: 200 }).catch((error) => {
    console.error("sitemap: could not read the guides", error);
    return [];
  });

  const staticPages = [
    { path: "", priority: 1 },
    { path: "/pamm", priority: 0.9 },
    { path: "/fukyaa", priority: 0.9 },
    { path: "/coaching", priority: 0.9 },
    { path: "/events", priority: 0.8 },
    { path: "/learn", priority: 0.7 },
    { path: "/contact", priority: 0.6 },
    { path: "/privacy", priority: 0.2 },
  ];

  return [
    ...staticPages.map((page) => ({
      url: `${site.url}${page.path}`,
      lastModified: updated,
      changeFrequency: "monthly" as const,
      priority: page.priority,
    })),
    // Guides carry their own last-changed time, which is more useful to a
    // crawler than a build timestamp shared by every page. "yearly" is
    // honest here rather than cautious: a guide is rewritten when it stops
    // being true, which is rarely.
    //
    // A read that fails drops the guides from the sitemap rather than
    // failing the build: a sitemap missing a page is a smaller problem than
    // a deployment that will not start.
    ...guides.map((guide) => ({
      url: `${site.url}/learn/${guide.slug}`,
      lastModified: new Date(guide.updated_at),
      changeFrequency: "yearly" as const,
      priority: 0.6,
    })),
  ];
}
