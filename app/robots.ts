import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/constants";

/**
 * Crawl rules: public storefront pages are open; admin, API routes and
 * personal/transactional pages are excluded. The sitemap is advertised here.
 */
export default function robots(): MetadataRoute.Robots {
  const base = getSiteUrl();

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api/", "/cart", "/checkout", "/login", "/track"],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
