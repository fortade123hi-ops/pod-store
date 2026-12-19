import {
  getDefaultColor,
  isColorAvailable,
} from "@/lib/catalog/selectors";
import type { CatalogProduct } from "@/lib/catalog/types";

/**
 * Blank products that can actually be customised right now: active colours and
 * at least one in-stock variant (an out-of-stock blank cannot be ordered).
 */
export function getDesignableProducts(
  products: CatalogProduct[],
): CatalogProduct[] {
  return products.filter(
    (product) =>
      product.kind === "blank" &&
      product.colors.length > 0 &&
      product.variants.some((variant) => variant.stockQuantity > 0),
  );
}

/** Product from `?product=<slug>`, falling back to the first designable one. */
export function resolveStudioProduct(
  products: CatalogProduct[],
  slug: string | null | undefined,
): CatalogProduct {
  const match = slug
    ? products.find((product) => product.slug === slug)
    : undefined;
  return match ?? products[0];
}

/**
 * Colour from `?color=<colorId>` when it belongs to the product and has stock;
 * otherwise the product's default colour.
 */
export function resolveStudioColorId(
  product: CatalogProduct,
  colorId: string | null | undefined,
): string | null {
  if (colorId) {
    const match = product.colors.find(
      (color) => color.id === colorId && isColorAvailable(product, color.id),
    );
    if (match) return match.id;
  }
  return getDefaultColor(product)?.id ?? product.colors[0]?.id ?? null;
}
