import type { Metadata } from "next";
import { Suspense } from "react";
import { CatalogEmpty } from "@/components/catalog/CatalogEmpty";
import { CatalogFilters } from "@/components/catalog/CatalogFilters";
import { CatalogPagination } from "@/components/catalog/CatalogPagination";
import { CatalogSkeleton } from "@/components/catalog/CatalogSkeleton";
import { CatalogUnavailable } from "@/components/catalog/CatalogUnavailable";
import { ProductGrid } from "@/components/catalog/ProductGrid";
import { Container } from "@/components/ui/Container";
import {
  buildShopHref,
  filterCatalogProducts,
  parseCatalogFilters,
} from "@/lib/catalog/filters";
import { getCatalog } from "@/lib/catalog/queries";
import { displaySypRate } from "@/lib/catalog/selectors";
import { SITE_NAME } from "@/lib/constants";
import { buildOpenGraph, buildTwitterCard } from "@/lib/seo";

const SHOP_TITLE = "المتجر";
const SHOP_DESCRIPTION =
  "تسوّق التيشيرتات والهوديات الجاهزة من ستايلك بألوان ومقاسات متعددة، أو اختر قطعة فارغة لتصميمها بنفسك.";

export const metadata: Metadata = {
  title: SHOP_TITLE,
  description: SHOP_DESCRIPTION,
  alternates: { canonical: "/shop" },
  openGraph: buildOpenGraph({
    title: `${SHOP_TITLE} | ${SITE_NAME}`,
    description: SHOP_DESCRIPTION,
    path: "/shop",
  }),
  twitter: buildTwitterCard({
    title: `${SHOP_TITLE} | ${SITE_NAME}`,
    description: SHOP_DESCRIPTION,
  }),
};

const SHOP_PAGE_SIZE = 12;

/** Filtered catalog: reads `searchParams` and cached catalog inside Suspense. */
async function CatalogResults({
  searchParams,
}: Pick<PageProps<"/shop">, "searchParams">) {
  const [params, result] = await Promise.all([searchParams, getCatalog()]);

  if (!result.ok) {
    return <CatalogUnavailable reason={result.reason} className="mt-8" />;
  }

  const { products, categories, settings } = result.data;
  const filters = parseCatalogFilters(params, categories);
  const filtered = filterCatalogProducts(products, filters);
  const totalPages = Math.max(1, Math.ceil(filtered.length / SHOP_PAGE_SIZE));
  const currentPage = Math.min(filters.page, totalPages);
  const visibleProducts = filtered.slice(
    (currentPage - 1) * SHOP_PAGE_SIZE,
    currentPage * SHOP_PAGE_SIZE,
  );
  const sypRate = displaySypRate(settings);
  const hasActiveFilters = filters.kind !== "all" || filters.category !== null;

  return (
    <div className="mt-8 space-y-6">
      {products.length > 0 && (
        <CatalogFilters
          categories={categories}
          products={products}
          filters={filters}
        />
      )}

      {filtered.length === 0 ? (
        <CatalogEmpty
          variant={products.length === 0 ? "empty" : "filtered"}
          resetHref={buildShopHref()}
        />
      ) : (
        <section aria-labelledby="catalog-results-title">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2
              id="catalog-results-title"
              className="text-sm font-bold text-muted-foreground"
            >
              {hasActiveFilters ? "نتائج التصفية" : "كل المنتجات"}
            </h2>
            <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
              عدد المنتجات:{" "}
              <span className="tabular-nums text-foreground">
                {filtered.length}
              </span>
            </p>
          </div>
          <ProductGrid products={visibleProducts} sypRate={sypRate} />
          <CatalogPagination
            page={currentPage}
            totalPages={totalPages}
            total={filtered.length}
            pageSize={SHOP_PAGE_SIZE}
            buildHref={(page) =>
              buildShopHref({
                kind: filters.kind,
                category: filters.category,
                page,
              })
            }
            className="mt-10"
          />
        </section>
      )}
    </div>
  );
}

export default function ShopPage({ searchParams }: PageProps<"/shop">) {
  return (
    <Container className="py-8 sm:py-12">
      <header className="max-w-2xl">
        <p className="text-sm font-bold text-brand">تشكيلة ستايلك</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
          المتجر
        </h1>
        <p className="mt-3 leading-8 text-muted-foreground">
          تيشيرتات وهوديات جاهزة للارتداء، أو قطع فارغة تنتظر تصميمك. اختر ما
          يناسب ذوقك، واطلب وادفع عند الاستلام.
        </p>
      </header>

      <Suspense fallback={<CatalogSkeleton />}>
        <CatalogResults searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
