"use client";

import { Check, TriangleAlert } from "lucide-react";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import {
  getProductSizes,
  getVariantStock,
  isColorAvailable,
} from "@/lib/catalog/selectors";
import type {
  ApparelSize,
  CatalogColor,
  CatalogProduct,
} from "@/lib/catalog/types";
import { contrastColor } from "@/lib/color";
import { cn } from "@/lib/utils";

type GarmentPickerProps = {
  products: CatalogProduct[];
  product: CatalogProduct;
  color: CatalogColor | null;
  size: ApparelSize | null;
  onProductChange: (productId: string) => void;
  onColorChange: (colorId: string) => void;
  onSizeChange: (size: ApparelSize) => void;
};

/**
 * Garment / colour / size selectors for the studio sidebar. Mirrors the radio
 * patterns of the product page so keyboard and screen-reader behaviour match.
 */
export function GarmentPicker({
  products,
  product,
  color,
  size,
  onProductChange,
  onColorChange,
  onSizeChange,
}: GarmentPickerProps) {
  const sizes = getProductSizes(product);
  const stock = color && size ? getVariantStock(product, color.id, size) : 0;

  return (
    <div className="space-y-5">
      <fieldset>
        <legend className="text-sm font-bold">القطعة</legend>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {products.map((option) => {
            const checked = option.id === product.id;
            return (
              <label key={option.id} className="relative block cursor-pointer">
                <input
                  type="radio"
                  name="studio-product"
                  value={option.id}
                  checked={checked}
                  onChange={() => onProductChange(option.id)}
                  className="peer sr-only"
                />
                <span
                  className={cn(
                    "flex min-h-11 items-center justify-between gap-2 rounded-2xl border-2 px-3 py-2.5 text-sm font-bold transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                    checked
                      ? "border-foreground bg-foreground text-background"
                      : "border-border bg-background hover:border-foreground/40",
                  )}
                >
                  <span className="min-w-0 truncate">{option.title}</span>
                  <span className="shrink-0 text-[11px] font-semibold opacity-75">
                    {GARMENT_TYPE_LABELS[option.garmentType]}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {product.colors.length > 0 && (
        <fieldset>
          <legend className="text-sm font-bold">
            اللون:{" "}
            <span className="font-semibold text-muted-foreground">
              {color?.name ?? "غير متاح"}
            </span>
          </legend>
          <div className="mt-3 flex flex-wrap gap-2.5">
            {product.colors.map((option) => {
              const available = isColorAvailable(product, option.id);
              const checked = option.id === color?.id;
              return (
                <label
                  key={option.id}
                  className={cn(
                    "relative block rounded-full",
                    available ? "cursor-pointer" : "cursor-not-allowed",
                  )}
                >
                  <input
                    type="radio"
                    name="studio-color"
                    value={option.id}
                    checked={checked}
                    disabled={!available}
                    onChange={() => onColorChange(option.id)}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      "grid size-11 place-items-center rounded-full border-2 bg-background transition-colors peer-checked:border-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
                      available
                        ? "hover:border-foreground/40"
                        : "border-dashed opacity-40",
                    )}
                  >
                    <span
                      className="grid size-7 place-items-center rounded-full border border-black/10"
                      style={{ backgroundColor: option.hexCode }}
                    >
                      {checked && (
                        <Check
                          className="size-3.5"
                          strokeWidth={3}
                          style={{ color: contrastColor(option.hexCode) }}
                          aria-hidden="true"
                        />
                      )}
                    </span>
                  </span>
                  <span className="sr-only">
                    {option.name}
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
              const available = getVariantStock(product, color?.id, option) > 0;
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
                    name="studio-size"
                    value={option}
                    checked={checked}
                    disabled={!available}
                    onChange={() => onSizeChange(option)}
                    className="peer sr-only"
                  />
                  <span
                    dir="ltr"
                    className={cn(
                      "grid h-11 min-w-12 place-items-center rounded-2xl border-2 px-3 text-sm font-bold transition-colors peer-checked:border-foreground peer-checked:bg-foreground peer-checked:text-background peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand",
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
            {color
              ? "غير متوفر حالياً بهذا المقاس"
              : "غير متوفر حالياً بهذا اللون"}
          </span>
        ) : stock <= 5 ? (
          <span className="inline-flex items-center gap-1.5 rounded-full border border-warning/30 bg-warning/10 px-3 py-1 text-xs font-bold">
            <TriangleAlert className="size-3.5 text-warning" aria-hidden="true" />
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
  );
}
