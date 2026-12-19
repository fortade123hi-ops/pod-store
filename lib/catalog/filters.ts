import type { CatalogCategory, CatalogProduct, ProductKind } from "@/lib/catalog/types";

export type CatalogKindFilter = "all" | ProductKind;

export type CatalogFilterState = {
  /** `all` or one of the product kinds. */
  kind: CatalogKindFilter;
  /** Category slug, or `null` for all categories. */
  category: string | null;
};

type RawSearchParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Normalise `/shop` query params. Unknown values are ignored (treated as
 * "all") instead of producing an error page for a hand-edited URL.
 */
export function parseCatalogFilters(
  searchParams: RawSearchParams,
  categories: CatalogCategory[],
): CatalogFilterState {
  const rawKind = firstValue(searchParams.kind);
  const kind: CatalogKindFilter =
    rawKind === "ready_made" || rawKind === "blank" ? rawKind : "all";

  const rawCategory = firstValue(searchParams.category);
  const category =
    rawCategory && categories.some((c) => c.slug === rawCategory)
      ? rawCategory
      : null;

  return { kind, category };
}

export function filterCatalogProducts(
  products: CatalogProduct[],
  filters: CatalogFilterState,
): CatalogProduct[] {
  return products.filter(
    (product) =>
      (filters.kind === "all" || product.kind === filters.kind) &&
      (filters.category === null ||
        product.category?.slug === filters.category),
  );
}

/** Build a `/shop` URL from filter state, omitting defaults. */
export function buildShopHref(
  filters: Partial<CatalogFilterState> = {},
): string {
  const params = new URLSearchParams();
  if (filters.kind && filters.kind !== "all") params.set("kind", filters.kind);
  if (filters.category) params.set("category", filters.category);
  const query = params.toString();
  return query ? `/shop?${query}` : "/shop";
}
