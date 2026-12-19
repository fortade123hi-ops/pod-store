import { formatSYP, formatUSD } from "@/lib/format";
import { cn } from "@/lib/utils";

type PriceTagProps = {
  priceCents: number;
  compareAtPriceCents?: number | null;
  /** Effective SYP-per-USD rate, or `null` to hide the SYP line. */
  sypRate: number | null;
  size?: "sm" | "lg";
  className?: string;
};

/**
 * Price display: USD is the primary (charged) amount, with the approximate
 * SYP equivalent underneath when an exchange rate is configured.
 */
export function PriceTag({
  priceCents,
  compareAtPriceCents = null,
  sypRate,
  size = "sm",
  className,
}: PriceTagProps) {
  const hasDiscount =
    compareAtPriceCents != null && compareAtPriceCents > priceCents;

  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span
          dir="ltr"
          className={cn(
            "font-extrabold tracking-tight text-foreground",
            size === "lg" ? "text-3xl" : "text-base sm:text-lg",
          )}
        >
          {formatUSD(priceCents)}
        </span>
        {hasDiscount && (
          <span
            dir="ltr"
            className={cn(
              "text-muted-foreground line-through",
              size === "lg" ? "text-base" : "text-xs sm:text-sm",
            )}
          >
            <span className="sr-only">السعر قبل الخصم: </span>
            {formatUSD(compareAtPriceCents)}
          </span>
        )}
      </div>
      {sypRate != null && (
        <span
          className={cn(
            "text-muted-foreground",
            size === "lg" ? "text-sm" : "text-[11px] sm:text-xs",
          )}
        >
          ≈ {formatSYP(priceCents, sypRate)}
          {size === "lg" && (
            <span className="ms-1 text-xs">(السعر التقريبي بالليرة السورية)</span>
          )}
        </span>
      )}
    </div>
  );
}
