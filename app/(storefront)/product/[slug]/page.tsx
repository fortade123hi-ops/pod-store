import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { ProductSkeleton } from "@/components/product/ProductSkeleton";
import { ProductView } from "@/components/product/ProductView";
import { Container } from "@/components/ui/Container";
import { getCatalog } from "@/lib/catalog/queries";
import { displaySypRate, getCardImage } from "@/lib/catalog/selectors";
import { isShamCashConfigured } from "@/lib/checkout/sham-cash";
import { SITE_NAME, getSupportWhatsAppNumber } from "@/lib/constants";
import { formatUSD } from "@/lib/format";
import { getApprovedProductReviews } from "@/lib/reviews/queries";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo";

/**
 * Placeholder param used when the catalog is empty or Supabase is not
 * configured at build time — Cache Components requires `generateStaticParams`
 * to return at least one entry. It always resolves to a 404. Real slugs that
 * were not known at build time are rendered on demand and cached (ISR).
 */
const PLACEHOLDER_SLUG = "__placeholder__";

export async function generateStaticParams() {
  const result = await getCatalog();
  if (!result.ok || result.data.products.length === 0) {
    return [{ slug: PLACEHOLDER_SLUG }];
  }
  return result.data.products.map((product) => ({ slug: product.slug }));
}

function truncate(text: string, maxLength = 155): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trimEnd()}…`;
}

export async function generateMetadata({
  params,
}: Pick<PageProps<"/product/[slug]">, "params">): Promise<Metadata> {
  const { slug } = await params;

  const notFoundMetadata: Metadata = {
    title: "المنتج غير موجود",
    robots: { index: false, follow: true },
  };
  if (slug === PLACEHOLDER_SLUG) return notFoundMetadata;

  const result = await getCatalog();
  if (!result.ok) return { title: "المنتج" };

  const product =
    result.data.products.find((item) => item.slug === slug) ?? null;
  if (!product) return notFoundMetadata;

  const shamCashAvailable = isShamCashConfigured(result.data.settings);
  const description = product.description
    ? truncate(product.description)
    : `اشترِ ${product.title} من ${SITE_NAME} بسعر ${formatUSD(product.basePriceCents)}. الدفع عند الاستلام${shamCashAvailable ? " أو شام كاش" : ""}.`;
  const imageUrl = getCardImage(product)?.url ?? null;
  const fullTitle = `${product.title} | ${SITE_NAME}`;
  const canonicalPath = `/product/${product.slug}`;
  const socialImage = imageUrl ? { url: imageUrl, alt: product.title } : null;

  return {
    title: product.title,
    description,
    alternates: { canonical: canonicalPath },
    openGraph: buildOpenGraph({
      title: fullTitle,
      description,
      path: canonicalPath,
      image: socialImage,
    }),
    twitter: buildTwitterCard({
      title: fullTitle,
      description,
      image: socialImage,
    }),
  };
}

async function ProductDetails({
  params,
}: Pick<PageProps<"/product/[slug]">, "params">) {
  const { slug } = await params;
  if (slug === PLACEHOLDER_SLUG) notFound();

  const result = await getCatalog();

  if (!result.ok) {
    return (
      <Container className="py-8 sm:py-12">
        <CatalogUnavailable reason={result.reason} titleAs="h1" />
      </Container>
    );
  }

  const { products, settings } = result.data;
  const product = products.find((item) => item.slug === slug);
  if (!product) notFound();

  const reviewsResult = await getApprovedProductReviews(product.id);
  const reviews = reviewsResult.ok ? reviewsResult.data : [];

  return (
    <ProductView
      product={product}
      allProducts={products}
      sypRate={displaySypRate(settings)}
      shamCashAvailable={isShamCashConfigured(settings)}
      reviews={reviews}
      whatsappNumber={getSupportWhatsAppNumber(settings)}
      shippingFeeCents={settings?.shippingFeeCents ?? null}
      freeShippingThresholdCents={
        settings?.freeShippingThresholdCents ?? null
      }
    />
  );
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductDetails params={params} />
    </Suspense>
  );
}
