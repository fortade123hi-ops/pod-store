import { SIZE_ORDER } from "@/lib/catalog/constants";
import type {
  ApparelSize,
  CatalogColor,
  CatalogProduct,
  CatalogVariant,
  StoreSettings,
} from "@/lib/catalog/types";

/**
 * Effective SYP-per-USD rate for display, or `null` when SYP should be hidden.
 * The schema default of `1` means "not configured yet", so only rates above 1
 * are treated as a real exchange rate.
 */
export function displaySypRate(
  settings: StoreSettings | null | undefined,
): number | null {
  const rate = settings?.sypExchangeRate;
  return rate != null && Number.isFinite(rate) && rate > 1 ? rate : null;
}

/** Whole-number discount percentage, or `null` when there is no real discount. */
export function getDiscountPercent(
  priceCents: number,
  compareAtPriceCents: number | null | undefined,
): number | null {
  if (
    compareAtPriceCents == null ||
    compareAtPriceCents <= priceCents ||
    compareAtPriceCents <= 0
  ) {
    return null;
  }
  const percent = Math.round((1 - priceCents / compareAtPriceCents) * 100);
  return percent > 0 ? percent : null;
}

export function getVariant(
  product: CatalogProduct,
  colorId: string | null | undefined,
  size: ApparelSize | null | undefined,
): CatalogVariant | undefined {
  if (!colorId || !size) return undefined;
  return product.variants.find(
    (variant) => variant.colorId === colorId && variant.size === size,
  );
}

export function getVariantStock(
  product: CatalogProduct,
  colorId: string | null | undefined,
  size: ApparelSize | null | undefined,
): number {
  return getVariant(product, colorId, size)?.stockQuantity ?? 0;
}

export function getColorStock(product: CatalogProduct, colorId: string): number {
  return product.variants.reduce(
    (total, variant) =>
      variant.colorId === colorId ? total + variant.stockQuantity : total,
    0,
  );
}

export function isColorAvailable(
  product: CatalogProduct,
  colorId: string,
): boolean {
  return getColorStock(product, colorId) > 0;
}

export function getTotalStock(product: CatalogProduct): number {
  return product.variants.reduce(
    (total, variant) => total + variant.stockQuantity,
    0,
  );
}

/** Sizes that have at least one variant for this product, in canonical order. */
export function getProductSizes(product: CatalogProduct): ApparelSize[] {
  const present = new Set(product.variants.map((variant) => variant.size));
  return SIZE_ORDER.filter((size) => present.has(size));
}

/** First colour with stock (falling back to the first colour of any stock). */
export function getDefaultColor(product: CatalogProduct): CatalogColor | null {
  return (
    product.colors.find((color) => isColorAvailable(product, color.id)) ??
    product.colors[0] ??
    null
  );
}

/** First in-stock size for a colour, or `null` when nothing is available. */
export function getDefaultSize(
  product: CatalogProduct,
  colorId: string | null | undefined,
): ApparelSize | null {
  if (!colorId) return null;
  for (const size of getProductSizes(product)) {
    if (getVariantStock(product, colorId, size) > 0) return size;
  }
  return null;
}

/** Whether a colour can actually be bought in any size. */
export function isProductPurchasable(product: CatalogProduct): boolean {
  return product.kind === "ready_made" && getTotalStock(product) > 0;
}

/** Primary image for cards and previews. */
export function getCardImage(
  product: CatalogProduct,
): { url: string; alt: string } | null {
  const image = product.images[0];
  if (image) {
    return { url: image.url, alt: image.alt ?? product.title };
  }
  const colorImage = product.colors.find((color) => color.imageUrl);
  if (colorImage?.imageUrl) {
    return { url: colorImage.imageUrl, alt: product.title };
  }
  return null;
}

/**
 * Related products for the "قد يعجبك أيضاً" section: same category first,
 * then same kind, then the rest — never the product itself.
 */
export function getRelatedProducts(
  all: CatalogProduct[],
  current: CatalogProduct,
  limit = 4,
): CatalogProduct[] {
  const others = all.filter((product) => product.id !== current.id);
  const sameCategory = current.category
    ? others.filter((product) => product.category?.id === current.category?.id)
    : [];
  const sameKind = others.filter(
    (product) =>
      product.kind === current.kind &&
      !sameCategory.some((candidate) => candidate.id === product.id),
  );
  const rest = others.filter(
    (product) =>
      !sameCategory.some((candidate) => candidate.id === product.id) &&
      !sameKind.some((candidate) => candidate.id === product.id),
  );
  return [...sameCategory, ...sameKind, ...rest].slice(0, limit);
}
