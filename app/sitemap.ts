import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { CATALOG_CACHE_TAG, getCatalog } from "@/lib/catalog/queries";
import { getCardImage } from "@/lib/catalog/selectors";
import { getSiteUrl } from "@/lib/constants";

type ChangeFrequency = NonNullable<
  MetadataRoute.Sitemap[number]["changeFrequency"]
>;

const STATIC_PAGES: Array<{
  path: string;
  changeFrequency: ChangeFrequency;
  priority: number;
}> = [
  { path: "/", changeFrequency: "weekly", priority: 1 },
  { path: "/shop", changeFrequency: "daily", priority: 0.9 },
  { path: "/studio", changeFrequency: "monthly", priority: 0.7 },
  { path: "/contact", changeFrequency: "monthly", priority: 0.4 },
  { path: "/terms", changeFrequency: "yearly", priority: 0.3 },
  { path: "/privacy", changeFrequency: "yearly", priority: 0.3 },
];

/**
 * XML sitemap: public storefront pages plus every active product. Cached
 * with the catalog's tag so publishing or hiding a product refreshes it.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheTag(CATALOG_CACHE_TAG);
  cacheLife("hours");

  const base = getSiteUrl();
  const lastModified = new Date();

  const entries: MetadataRoute.Sitemap = STATIC_PAGES.map((page) => ({
    url: page.path === "/" ? base : `${base}${page.path}`,
    lastModified,
    changeFrequency: page.changeFrequency,
    priority: page.priority,
  }));

  const result = await getCatalog();
  if (result.ok) {
    for (const product of result.data.products) {
      const image = getCardImage(product);
      entries.push({
        url: `${base}/product/${product.slug}`,
        lastModified,
        changeFrequency: "weekly",
        priority: 0.8,
        ...(image ? { images: [image.url] } : {}),
      });
    }
  }

  return entries;
}
