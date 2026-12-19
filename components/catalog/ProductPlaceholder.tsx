import { Shirt, ShoppingBag } from "lucide-react";
import { GARMENT_TYPE_LABELS } from "@/lib/catalog/constants";
import type { GarmentType } from "@/lib/catalog/types";
import { contrastColor, normalizeHex } from "@/lib/color";
import { cn } from "@/lib/utils";

type ProductPlaceholderProps = {
  title: string;
  garmentType: GarmentType;
  /** Tint for the garment tile; falls back to a neutral grey. */
  colorHex?: string | null;
  colorName?: string | null;
  className?: string;
  showCaption?: boolean;
};

/**
 * Stylised stand-in used when a product (or the selected colour) has no
 * uploaded photo yet. It still reflects the chosen garment colour, so colour
 * swatches stay meaningful before real mockups exist.
 */
export function ProductPlaceholder({
  title,
  garmentType,
  colorHex,
  colorName,
  className,
  showCaption = true,
}: ProductPlaceholderProps) {
  const hex = normalizeHex(colorHex ?? "") ?? "#e4e4e7";
  const ink = contrastColor(hex);
  const Icon = garmentType === "tote" ? ShoppingBag : Shirt;
  const garmentLabel = GARMENT_TYPE_LABELS[garmentType];
  const label = `معاينة توضيحية: ${garmentLabel}${
    colorName ? ` بلون ${colorName}` : ""
  } — ${title}`;

  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-muted",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className="absolute -top-10 -end-10 size-36 rounded-full bg-brand-soft blur-2xl"
      />
      <span
        aria-hidden="true"
        className="absolute -bottom-12 -start-12 size-36 rounded-full bg-background/70 blur-2xl"
      />
      <span
        aria-hidden="true"
        className="relative grid aspect-square w-[52%] max-w-56 min-w-20 place-items-center rounded-[2rem] shadow-soft ring-1 ring-black/5"
        style={{ backgroundColor: hex }}
      >
        <Icon className="size-1/2" style={{ color: ink }} strokeWidth={1.4} />
      </span>
      {showCaption && (
        <span
          aria-hidden="true"
          className="relative mt-4 rounded-full bg-background/90 px-3 py-1 text-[11px] font-bold text-muted-foreground shadow-sm"
        >
          معاينة توضيحية
        </span>
      )}
    </div>
  );
}
