import type { Metadata } from "next";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  SITE_TAGLINE,
  getContactInfo,
  getSiteUrl,
} from "@/lib/constants";

/**
 * SEO helpers shared by metadata exports, JSON-LD blocks, the sitemap and
 * robots.txt. Everything here is server-safe and derives absolute URLs from
 * the canonical site origin (`NEXT_PUBLIC_SITE_URL`, see `getSiteUrl`).
 */

/**
 * Serialise data for an inline `<script type="application/ld+json">` tag.
 * Escapes characters that could break out of the script element.
 */
export function serializeJsonLd(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

/** Absolute URL for a site-relative path, e.g. `/shop` → `https://…/shop`. */
export function absoluteUrl(path = "/"): string {
  const base = getSiteUrl();
  if (!path || path === "/") return base;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Default social sharing image (`public/og-image.png`, 1200×630). */
export const DEFAULT_OG_IMAGE = {
  url: "/og-image.png",
  alt: `${SITE_NAME} — ${SITE_TAGLINE}`,
  width: 1200,
  height: 630,
};

/** Default document title used on the homepage and as the site fallback. */
export const DEFAULT_SITE_TITLE = `${SITE_NAME} | ${SITE_TAGLINE}`;

export type SocialImage = {
  /** Absolute URL or site-relative path resolved against `metadataBase`. */
  url: string;
  alt: string;
  width?: number;
  height?: number;
};

type OpenGraphMetadata = NonNullable<Metadata["openGraph"]>;
type TwitterMetadata = NonNullable<Metadata["twitter"]>;

/**
 * Open Graph fields for a storefront page. Falls back to the branded
 * `/og-image.png` card when the page has no image of its own.
 */
export function buildOpenGraph({
  title,
  description,
  path,
  image,
}: {
  title: string;
  description: string;
  path: string;
  image?: SocialImage | null;
}): OpenGraphMetadata {
  return {
    type: "website",
    locale: "ar_SY",
    siteName: SITE_NAME,
    title,
    description,
    url: path,
    images: [image ?? DEFAULT_OG_IMAGE],
  };
}

/** Twitter/X card matching `buildOpenGraph`. */
export function buildTwitterCard({
  title,
  description,
  image,
}: {
  title: string;
  description: string;
  image?: SocialImage | null;
}): TwitterMetadata {
  const resolved = image ?? DEFAULT_OG_IMAGE;
  return {
    card: "summary_large_image",
    title,
    description,
    images: [{ url: resolved.url, alt: resolved.alt }],
  };
}

function organizationId(): string {
  return `${getSiteUrl()}/#organization`;
}

/**
 * Schema.org Organization describing the store. Only public, env-provided
 * contact details are included; no secrets or admin data ever enter JSON-LD.
 */
export function buildOrganizationNode() {
  const contact = getContactInfo();
  const hasContact = Boolean(
    contact.phone || contact.email || contact.whatsapp,
  );

  return {
    "@type": "Organization",
    "@id": organizationId(),
    name: SITE_NAME,
    alternateName: "Stylek",
    url: `${getSiteUrl()}/`,
    logo: absoluteUrl("/icon.svg"),
    description: SITE_DESCRIPTION,
    address: {
      "@type": "PostalAddress",
      addressLocality: "حلب",
      addressCountry: "SY",
    },
    areaServed: { "@type": "City", name: "حلب" },
    contactPoint: hasContact
      ? {
          "@type": "ContactPoint",
          contactType: "customer service",
          availableLanguage: ["ar"],
          ...(contact.phone ? { telephone: contact.phone } : {}),
          ...(contact.email ? { email: contact.email } : {}),
        }
      : undefined,
    sameAs: contact.whatsapp
      ? [`https://wa.me/${contact.whatsapp}`]
      : undefined,
  };
}

/** Schema.org WebSite node linked to the Organization. */
export function buildWebSiteNode() {
  return {
    "@type": "WebSite",
    "@id": `${getSiteUrl()}/#website`,
    name: SITE_NAME,
    alternateName: "Stylek",
    url: `${getSiteUrl()}/`,
    description: SITE_DESCRIPTION,
    inLanguage: "ar",
    publisher: { "@id": organizationId() },
  };
}

/** Organization + WebSite graph rendered once in the storefront layout. */
export function buildSiteJsonLd() {
  return {
    "@context": "https://schema.org",
    "@graph": [buildOrganizationNode(), buildWebSiteNode()],
  };
}

export type BreadcrumbItem = { name: string; path: string };

/** Schema.org BreadcrumbList from an ordered list of crumbs. */
export function buildBreadcrumbJsonLd(items: BreadcrumbItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}
