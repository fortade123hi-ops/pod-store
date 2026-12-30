"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  Banknote,
  Check,
  Minus,
  Palette,
  Plus,
  Ruler,
  Shirt,
  ShoppingBag,
  TriangleAlert,
} from "lucide-react";
import { PriceTag } from "@/components/catalog/PriceTag";
import { ProductGallery } from "@/components/product/ProductGallery";
import { buttonVariants } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics/client";
import { addCartItem } from "@/lib/cart/store";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import {
  getDefaultColor,
  getDefaultSize,
  getDiscountPercent,
  getProductSizes,
  getTotalStock,
  getVariant,
  getVariantStock,
  isColorAvailable,
} from "@/lib/catalog/selectors";
import type {
  ApparelSize,
  CatalogColor,
  CatalogImage,
  CatalogProduct,
} from "@/lib/catalog/types";
import { contrastColor } from "@/lib/color";
import { cn } from "@/lib/utils";

type ProductPurchaseProps = {
  product: CatalogProduct;
  /** Effective SYP-per-USD rate for display, or `null` to hide SYP. */
  sypRate: number | null;
  /** Whether Sham Cash is enabled and fully configured for checkout. */
  shamCashAvailable: boolean;
};

/** Colour-specific photo first (when present), then the shared product photos. */
function buildGalleryImages(
  product: CatalogProduct,
  color: CatalogColor | null,
): CatalogImage[] {
  const images: CatalogImage[] = [];
  const seen = new Set<string>();

  const push = (id: string, url: string, alt: string | null) => {
    if (seen.has(url)) return;
    seen.add(url);
    images.push({ id, url, alt });
  };

  if (color?.imageUrl) {
    push(
      `color-${color.id}`,
      color.imageUrl,
      `${product.title} بلون ${color.name}`,
    );
  }
  for (const image of product.images) {
    push(image.id, image.url, image.alt);
  }
  return images;
}

/**
 * Two-column product area: colour-aware gallery + purchase controls.
 * Client-side because the gallery preview follows the selected colour and
 * adding to the cart touches the localStorage cart store.
 */
export function ProductPurchase({
  product,
  sypRate,
  shamCashAvailable,
}: ProductPurchaseProps) {
  const isBlank = product.kind === "blank";

  const [colorId, setColorId] = useState<string | null>(
    () => getDefaultColor(product)?.id ?? null,
  );
  const [size, setSize] = useState<ApparelSize | null>(() => {
    const color = getDefaultColor(product);
    return color ? getDefaultSize(product, color.id) : null;
  });
  const [quantity, setQuantity] = useState(1);
  const [imageIndex, setImageIndex] = useState(0);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimer = useRef<number | null>(null);

  // Clear the "added" confirmation timer when the component unmounts.
  useEffect(() => {
    return () => {
      if (addedTimer.current != null) {
        window.clearTimeout(addedTimer.current);
      }
    };
  }, []);

  // Anonymous funnel: one `product_view` per product per mount/navigation.
  const trackedProductRef = useRef<string | null>(null);
  useEffect(() => {
    const viewKey = `${product.id}:${product.slug}`;
    if (trackedProductRef.current === viewKey) return;
    trackedProductRef.current = viewKey;
    trackEvent("product_view", {
      productId: product.id,
      productSlug: product.slug,
    });
  }, [product.id, product.slug]);

  const selectedColor =
    product.colors.find((color) => color.id === colorId) ?? null;
  const selectedVariant = getVariant(product, colorId, size);
  const stock = selectedVariant?.stockQuantity ?? 0;
  const unitPriceCents = selectedVariant?.priceCents ?? product.basePriceCents;
  const discount = getDiscountPercent(
    unitPriceCents,
    product.compareAtPriceCents,
  );
  const sizes = getProductSizes(product);
  const galleryImages = buildGalleryImages(product, selectedColor);
  const activeImageIndex =
    galleryImages.length === 0
      ? 0
      : Math.min(imageIndex, galleryImages.length - 1);
  const maxQuantity = Math.max(1, stock);
  const effectiveQuantity = Math.min(quantity, maxQuantity);
  const soldOut = !isBlank && getTotalStock(product) === 0;
  const canAddToCart =
    !isBlank &&
    !soldOut &&
    selectedVariant != null &&
    stock > 0 &&
    selectedColor != null;
  const studioHref = `/studio?product=${encodeURIComponent(product.slug)}${
    colorId ? `&color=${encodeURIComponent(colorId)}` : ""
  }`;

  function handleColorChange(nextColorId: string) {
    if (nextColorId === colorId) return;
    setColorId(nextColorId);
    setSize(getDefaultSize(product, nextColorId));
    setQuantity(1);
    setImageIndex(0);
    setJustAdded(false);
  }

  function handleSizeChange(nextSize: ApparelSize) {
    if (nextSize === size) return;
    setSize(nextSize);
    setQuantity(1);
    setJustAdded(false);
  }

  function handleAddToCart() {
    if (!canAddToCart || !selectedVariant || !selectedColor || !size) return;

    addCartItem({
      kind: "ready_made",
      key: `ready_made:${selectedVariant.id}`,
      slug: product.slug,
      productId: product.id,
      variantId: selectedVariant.id,
      title: product.title,
      garmentType: product.garmentType,
      colorName: selectedColor.name,
      colorHex: selectedColor.hexCode,
      size,
      unitPriceCents: selectedVariant.priceCents,
      quantity: effectiveQuantity,
      maxQuantity: stock,
      imageUrl: galleryImages[0]?.url ?? null,
    });

    trackEvent("add_to_cart", {
      productId: product.id,
      productSlug: product.slug,
      valueCents: selectedVariant.priceCents * effectiveQuantity,
      quantity: effectiveQuantity,
      kind: "ready_made",
    });

    setJustAdded(true);
    if (addedTimer.current != null) {
      window.clearTimeout(addedTimer.current);
    }
    addedTimer.current = window.setTimeout(() => setJustAdded(false), 4000);
  }

  const galleryBadge = isBlank ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1 text-xs font-bold text-background shadow-sm">
      <Palette className="size-3.5" aria-hidden="true" />
      {PRODUCT_KIND_LABELS.blank}
    </span>
  ) : discount != null ? (
    <span className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-brand-foreground shadow-sm">
      خصم {discount}%
    </span>
  ) : null;

  const meta = [
    PRODUCT_KIND_LABELS[product.kind],
    GARMENT_TYPE_LABELS[product.garmentType],
    product.category?.name,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start lg:gap-12">
      <ProductGallery
        title={product.title}
        garmentType={product.garmentType}
        images={galleryImages}
        activeIndex={activeImageIndex}
        onSelectIndex={setImageIndex}
        placeholderColorHex={selectedColor?.hexCode ?? null}
        placeholderColorName={selectedColor?.name ?? null}
        badge={galleryBadge}
      />

      <div className="flex min-w-0 flex-col gap-6">
        <div>
          <p className="text-xs font-bold text-brand sm:text-sm">{meta}</p>
          <h1 className="mt-2 text-2xl leading-snug font-extrabold tracking-tight sm:text-3xl lg:text-4xl">
            {product.title}
          </h1>
          {product.description && (
            <p className="mt-3 leading-8 text-muted-foreground">
              {product.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <PriceTag
            priceCents={unitPriceCents}
            compareAtPriceCents={product.compareAtPriceCents}
            sypRate={sypRate}
            size="lg"
          />
          {!isBlank && discount != null && (
            <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
              وفّر {discount}%
            </span>
          )}
        </div>

        <div className="space-y-5 border-t border-border pt-6">
          {product.colors.length > 0 && (
            <fieldset>
              <legend className="text-sm font-bold">
                اللون:{" "}
                <span className="font-semibold text-muted-foreground">
                  {selectedColor?.name ?? "غير متاح"}
                </span>
              </legend>
              <div className="mt-3 flex flex-wrap gap-2.5">
                {product.colors.map((color) => {
                  const available = isColorAvailable(product, color.id);
                  const checked = color.id === colorId;
                  return (
                    <label
                      key={color.id}
                      className={cn(
                        "relative block rounded-full",
                        available ? "cursor-pointer" : "cursor-not-allowed",
                      )}
                    >
                      <input
                        type="radio"
                        name="product-color"
                        value={color.id}
                        checked={checked}
                        disabled={!available}
                        onChange={() => handleColorChange(color.id)}
                        className="peer sr-only"
                      />
                      <span
                        className={cn(
                          "grid size-12 place-items-center rounded-full border-2 bg-background transition-colors peer-checked:border-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                          available
                            ? "hover:border-foreground/40"
                            : "border-dashed opacity-40",
                        )}
                      >
                        <span
                          className="grid size-8 place-items-center rounded-full border border-black/10"
                          style={{ backgroundColor: color.hexCode }}
                        >
                          {checked && (
                            <Check
                              className="size-4"
                              strokeWidth={3}
                              style={{ color: contrastColor(color.hexCode) }}
                              aria-hidden="true"
                            />
                          )}
                        </span>
                      </span>
                      <span className="sr-only">
                        {color.name}
                        {available ? "" : " — غير متوفر حالياً"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          {sizes.length > 0 && (
            <fieldset>
              <legend className="text-sm font-bold">
                المقاس:{" "}
                <span className="font-semibold text-muted-foreground">
                  {size ?? "—"}
                </span>
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {sizes.map((option) => {
                  const available = getVariantStock(product, colorId, option) > 0;
                  const checked = option === size;
                  return (
                    <label
                      key={option}
                      className={cn(
                        available ? "cursor-pointer" : "cursor-not-allowed",
                      )}
                    >
                      <input
                        type="radio"
                        name="product-size"
                        value={option}
                        checked={checked}
                        disabled={!available}
                        onChange={() => handleSizeChange(option)}
                        className="peer sr-only"
                      />
                      <span
                        dir="ltr"
                        className={cn(
                          "grid h-11 min-w-14 place-items-center rounded-2xl border-2 px-3 text-sm font-bold transition-colors peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                          available
                            ? "border-border bg-background hover:border-foreground/40"
                            : "border-dashed border-border bg-muted text-muted-foreground/60 line-through",
                        )}
                      >
                        {option}
                      </span>
                      <span className="sr-only">
                        {available ? "" : " — غير متوفر"}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <p aria-live="polite" className="text-sm">
            {stock <= 0 ? (
              <span className="inline-flex items-center gap-1.5 font-semibold text-danger">
                <TriangleAlert className="size-4" aria-hidden="true" />
                {selectedVariant
                  ? "غير متوفر حالياً بهذا المقاس"
                  : "غير متوفر حالياً بهذا اللون"}
              </span>
            ) : stock <= 5 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-bold">
                <TriangleAlert
                  className="size-3.5 text-warning"
                  aria-hidden="true"
                />
                بقي {stock} فقط في المخزون
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-brand">
                <Check className="size-4" aria-hidden="true" />
                متوفر في المخزون
              </span>
            )}
          </p>
        </div>

        {isBlank ? (
          <div className="space-y-3">
            <Link
              href={studioHref}
              aria-disabled={!selectedColor}
              className={cn(
                buttonVariants({ size: "lg", className: "w-full" }),
                !selectedColor && "pointer-events-none opacity-50",
              )}
            >
              <Palette className="size-5" aria-hidden="true" />
              صمّم هذه القطعة في الاستوديو
            </Link>
            <p className="text-xs leading-6 text-muted-foreground">
              اختر اللون هنا، ثم ارفع صورتك أو أضف نصك في الاستوديو، واختر مقاسك
              هناك لإضافة تصميمك إلى السلة.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-col gap-3 sm:flex-row">
              <div
                role="group"
                aria-label="الكمية"
                className="flex h-12 items-center justify-between rounded-full border border-border bg-background px-1 sm:w-40"
              >
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(Math.max(1, effectiveQuantity - 1))
                  }
                  disabled={effectiveQuantity <= 1}
                  aria-label="تقليل الكمية"
                  className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <Minus className="size-4" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  aria-atomic="true"
                  className="min-w-8 text-center text-sm font-extrabold tabular-nums"
                >
                  {effectiveQuantity}
                  <span className="sr-only"> قطعة</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(Math.min(maxQuantity, effectiveQuantity + 1))
                  }
                  disabled={effectiveQuantity >= maxQuantity}
                  aria-label="زيادة الكمية"
                  className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={!canAddToCart}
                className={buttonVariants({
                  size: "lg",
                  className: "sm:flex-1",
                })}
              >
                <ShoppingBag className="size-5" aria-hidden="true" />
                {soldOut
                  ? "غير متوفر حالياً"
                  : !selectedVariant
                    ? "اختر اللون والمقاس"
                    : stock <= 0 || !selectedColor
                      ? "غير متوفر حالياً"
                      : "أضف إلى السلة"}
              </button>
            </div>

            <div aria-live="polite">
              {justAdded && (
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl border border-brand/20 bg-brand-soft px-4 py-3 text-sm font-semibold text-brand">
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="size-4" aria-hidden="true" />
                    تمت الإضافة إلى السلة ({effectiveQuantity})
                  </span>
                  <Link
                    href="/cart"
                    className="underline underline-offset-4 hover:text-brand-hover"
                  >
                    عرض السلة
                  </Link>
                </p>
              )}
            </div>
          </div>
        )}

        <ul className="grid gap-2.5 border-t border-border pt-5 text-sm text-muted-foreground sm:grid-cols-2">
          {isBlank ? (
            <li className="inline-flex items-center gap-2">
              <Palette className="size-4 shrink-0 text-brand" aria-hidden="true" />
              تصميم مباشر على القطعة
            </li>
          ) : (
            <li className="inline-flex items-center gap-2">
              <Banknote className="size-4 shrink-0 text-brand" aria-hidden="true" />
              {shamCashAvailable
                ? "الدفع عند الاستلام أو شام كاش"
                : "الدفع عند الاستلام"}
            </li>
          )}
          <li className="inline-flex items-center gap-2">
            <BadgeCheck
              className="size-4 shrink-0 text-brand"
              aria-hidden="true"
            />
            جودة طباعة عالية
          </li>
          {sizes.length > 0 && (
            <li className="inline-flex items-center gap-2">
              <Ruler className="size-4 shrink-0 text-brand" aria-hidden="true" />
              متوفر بمقاسات {sizes.join("، ")}
            </li>
          )}
          {product.colors.length > 0 && (
            <li className="inline-flex items-center gap-2">
              <Shirt className="size-4 shrink-0 text-brand" aria-hidden="true" />
              {product.colors.length} ألوان متاحة
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}
