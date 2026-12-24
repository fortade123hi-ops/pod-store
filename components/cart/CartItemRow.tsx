"use client";

import Image from "next/image";
import Link from "next/link";
import { Minus, Plus, Trash2 } from "lucide-react";
import { ProductPlaceholder } from "@/components/catalog/ProductPlaceholder";
import { getCartLineTotalCents } from "@/lib/cart/totals";
import type { CartItem } from "@/lib/cart/types";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import { formatSYP, formatUSD } from "@/lib/format";

type CartItemRowProps = {
  item: CartItem;
  sypRate: number | null;
  onQuantityChange: (key: string, quantity: number) => void;
  onRemove: (key: string) => void;
};

function ItemThumbnail({ item }: { item: CartItem }) {
  const imageUrl =
    item.kind === "ready_made" ? item.imageUrl : item.previewUrl;

  if (imageUrl) {
    return (
      <Image
        src={imageUrl}
        alt=""
        fill
        sizes="96px"
        className="object-cover"
        // Custom design previews are inline data URLs (private bucket), which
        // the Next.js image optimizer cannot fetch.
        unoptimized={imageUrl.startsWith("data:")}
      />
    );
  }

  return (
    <ProductPlaceholder
      title={item.title}
      garmentType={item.garmentType}
      colorHex={item.colorHex}
      colorName={item.colorName}
      showCaption={false}
    />
  );
}

/** One cart line: thumbnail, details, quantity stepper, line total, remove. */
export function CartItemRow({
  item,
  sypRate,
  onQuantityChange,
  onRemove,
}: CartItemRowProps) {
  const lineTotalCents = getCartLineTotalCents(item);
  const atMax = item.quantity >= item.maxQuantity;
  // Variant suffix keeps controls distinguishable when the same product is in
  // the cart in more than one colour/size.
  const variantLabel = `${item.title} — ${item.colorName}، مقاس ${item.size}`;

  return (
    <li className="flex gap-3 rounded-3xl border border-border bg-card p-3 sm:gap-4 sm:p-4">
      <div className="relative size-20 shrink-0 overflow-hidden rounded-2xl border border-border bg-muted sm:size-24">
        <ItemThumbnail item={item} />
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <h3 className="text-sm font-bold leading-6 sm:text-base">
                {item.kind === "ready_made" ? (
                  <Link
                    href={`/product/${item.slug}`}
                    className="transition-colors hover:text-brand"
                  >
                    {item.title}
                  </Link>
                ) : (
                  item.title
                )}
              </h3>
              {item.kind === "custom" && (
                <span className="rounded-full bg-foreground px-2 py-0.5 text-[10px] font-bold text-background">
                  تصميم خاص
                </span>
              )}
            </div>
            <ul className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground sm:text-sm">
              <li className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-3 rounded-full border border-black/10"
                  style={{ backgroundColor: item.colorHex }}
                />
                <span className="sr-only">اللون:</span>
                {item.colorName}
              </li>
              <li>
                المقاس:{" "}
                <span dir="ltr" className="font-bold text-foreground">
                  {item.size}
                </span>
              </li>
              <li className="hidden sm:inline">
                النوع: {GARMENT_TYPE_LABELS[item.garmentType]}
              </li>
              <li>
                سعر القطعة:{" "}
                <span dir="ltr" className="font-semibold text-foreground">
                  {formatUSD(item.unitPriceCents)}
                </span>
              </li>
            </ul>
          </div>

          <button
            type="button"
            onClick={() => onRemove(item.key)}
            aria-label={`حذف ${variantLabel} من السلة`}
            className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
          >
            <Trash2 className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-auto flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
          <div className="flex flex-col gap-1">
            <div
              role="group"
              aria-label={`كمية ${variantLabel}`}
              className="flex h-12 w-40 items-center justify-between rounded-full border border-border bg-background px-1"
            >
              <button
                type="button"
                onClick={() => onQuantityChange(item.key, item.quantity - 1)}
                disabled={item.quantity <= 1}
                aria-label={`تقليل كمية ${variantLabel}`}
                className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
              >
                <Minus className="size-3.5" aria-hidden="true" />
              </button>
              <span
                aria-live="polite"
                aria-atomic="true"
                className="min-w-6 text-center text-sm font-extrabold tabular-nums"
              >
                {item.quantity}
                <span className="sr-only"> قطعة</span>
              </span>
              <button
                type="button"
                onClick={() => onQuantityChange(item.key, item.quantity + 1)}
                disabled={atMax}
                aria-label={`زيادة كمية ${variantLabel}`}
                className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
              >
                <Plus className="size-3.5" aria-hidden="true" />
              </button>
            </div>
            {atMax && item.maxQuantity > 0 && (
              <p className="text-[11px] font-semibold text-muted-foreground">
                الكمية القصوى المتاحة:{" "}
                <span className="tabular-nums">{item.maxQuantity}</span>
              </p>
            )}
          </div>

          <div className="text-end">
            <p className="text-[11px] text-muted-foreground">إجمالي القطعة</p>
            <p
              dir="ltr"
              className="text-base font-extrabold tabular-nums sm:text-lg"
            >
              {formatUSD(lineTotalCents)}
            </p>
            {sypRate != null && (
              <p className="text-[11px] text-muted-foreground">
                ≈ {formatSYP(lineTotalCents, sypRate)}
              </p>
            )}
          </div>
        </div>
      </div>
    </li>
  );
}
