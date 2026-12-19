import Image from "next/image";
import Link from "next/link";
import { Palette } from "lucide-react";
import { PriceTag } from "@/components/catalog/PriceTag";
import { ProductPlaceholder } from "@/components/catalog/ProductPlaceholder";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import {
  getCardImage,
  getDiscountPercent,
  getTotalStock,
} from "@/lib/catalog/selectors";
import type { CatalogProduct } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type ProductCardProps = {
  product: CatalogProduct;
  sypRate: number | null;
  className?: string;
};

/** Catalog grid card. The whole card is one link — no nested interactive elements. */
export function ProductCard({ product, sypRate, className }: ProductCardProps) {
  const image = getCardImage(product);
  const discount = getDiscountPercent(
    product.basePriceCents,
    product.compareAtPriceCents,
  );
  const isBlank = product.kind === "blank";
  const soldOut = !isBlank && getTotalStock(product) === 0;
  const previewColor = product.colors[0] ?? null;
  const meta = [
    GARMENT_TYPE_LABELS[product.garmentType],
    product.category?.name,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Link
      href={`/product/${product.slug}`}
      className={cn(
        "group flex h-full flex-col overflow-hidden rounded-3xl border border-border bg-card transition-shadow hover:shadow-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        className,
      )}
    >
      <div className="relative aspect-[4/5] overflow-hidden bg-muted">
        {image ? (
          <Image
            src={image.url}
            alt={image.alt}
            fill
            sizes="(min-width: 1280px) 22vw, (min-width: 1024px) 30vw, 50vw"
            className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        ) : (
          <ProductPlaceholder
            title={product.title}
            garmentType={product.garmentType}
            colorHex={previewColor?.hexCode}
            colorName={previewColor?.name}
          />
        )}

        <div className="absolute start-2.5 top-2.5 flex flex-wrap gap-1.5">
          {isBlank ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-bold text-background shadow-sm">
              <Palette className="size-3" aria-hidden="true" />
              {PRODUCT_KIND_LABELS.blank}
            </span>
          ) : soldOut ? (
            <span className="rounded-full bg-foreground/90 px-2.5 py-1 text-[11px] font-bold text-background shadow-sm">
              نفدت الكمية
            </span>
          ) : discount != null ? (
            <span className="rounded-full bg-brand px-2.5 py-1 text-[11px] font-bold text-brand-foreground shadow-sm">
              خصم {discount}%
            </span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:gap-2 sm:p-4">
        <p className="text-[11px] font-semibold text-muted-foreground sm:text-xs">
          {meta}
        </p>
        <h3 className="line-clamp-2 text-sm leading-6 font-bold sm:text-base">
          {product.title}
        </h3>

        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <PriceTag
            priceCents={product.basePriceCents}
            compareAtPriceCents={product.compareAtPriceCents}
            sypRate={sypRate}
          />
          {product.colors.length > 0 && (
            <div className="flex shrink-0 items-center gap-1">
              <span className="sr-only">
                متوفر بـ {product.colors.length} ألوان
              </span>
              <span aria-hidden="true" className="flex items-center gap-1">
                {product.colors.slice(0, 4).map((color) => (
                  <span
                    key={color.id}
                    className="size-3.5 rounded-full border border-black/10"
                    style={{ backgroundColor: color.hexCode }}
                  />
                ))}
                {product.colors.length > 4 && (
                  <span className="text-[10px] font-semibold text-muted-foreground">
                    +{product.colors.length - 4}
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
