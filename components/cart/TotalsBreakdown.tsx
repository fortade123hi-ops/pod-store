import { Truck } from "lucide-react";
import { formatSYP, formatUSD } from "@/lib/format";
import { cn } from "@/lib/utils";

type TotalsBreakdownProps = {
  subtotalCents: number;
  shippingFeeCents: number;
  totalCents: number;
  freeShippingApplied: boolean;
  amountToFreeShippingCents: number | null;
  thresholdCents: number | null;
  /** False when store settings are missing and shipping cannot be shown. */
  shippingKnown: boolean;
  sypRate: number | null;
  className?: string;
};

function PriceLines({
  cents,
  sypRate,
  strong = false,
}: {
  cents: number;
  sypRate: number | null;
  strong?: boolean;
}) {
  return (
    <span className="flex flex-col items-end gap-0.5">
      <span
        dir="ltr"
        className={cn(
          "tabular-nums",
          strong ? "text-2xl font-extrabold" : "text-sm font-bold",
        )}
      >
        {formatUSD(cents)}
      </span>
      {sypRate != null && (
        <span
          className={cn(
            "text-muted-foreground",
            strong ? "text-xs" : "text-[11px]",
          )}
        >
          ≈ {formatSYP(cents, sypRate)}
          {strong && <span className="ms-1">(تقريبي)</span>}
        </span>
      )}
    </span>
  );
}

/**
 * Shared order totals (subtotal, shipping, grand total) with the free-shipping
 * progress hint. Mirrors the shipping rule inside `place_order` for display;
 * the RPC computes the authoritative amounts.
 */
export function TotalsBreakdown({
  subtotalCents,
  shippingFeeCents,
  totalCents,
  freeShippingApplied,
  amountToFreeShippingCents,
  thresholdCents,
  shippingKnown,
  sypRate,
  className,
}: TotalsBreakdownProps) {
  const progress =
    thresholdCents != null && thresholdCents > 0
      ? Math.min(
          100,
          Math.max(0, Math.round((subtotalCents / thresholdCents) * 100)),
        )
      : 0;

  return (
    <div className={cn("space-y-4", className)}>
      {thresholdCents != null && thresholdCents > 0 && subtotalCents > 0 && (
        <div>
          {freeShippingApplied ? (
            <p className="flex items-center gap-2 rounded-2xl border border-brand/20 bg-brand-soft px-3.5 py-2.5 text-xs font-bold leading-5 text-brand">
              <Truck className="size-4 shrink-0" aria-hidden="true" />
              رائع! طلبك مؤهل للشحن المجاني.
            </p>
          ) : amountToFreeShippingCents != null &&
            amountToFreeShippingCents > 0 ? (
            <div className="rounded-2xl border border-border bg-muted/60 px-3.5 py-3">
              <p className="text-xs font-semibold leading-6">
                أضف{" "}
                <span dir="ltr" className="font-extrabold tabular-nums">
                  {formatUSD(amountToFreeShippingCents)}
                </span>{" "}
                إضافية للحصول على شحن مجاني
              </p>
              <div
                role="progressbar"
                aria-label="التقدم نحو الشحن المجاني"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progress}
                className="mt-2 h-2 overflow-hidden rounded-full bg-border"
              >
                <div
                  aria-hidden="true"
                  className="h-full rounded-full bg-brand transition-[width] duration-300"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
          ) : null}
        </div>
      )}

      <dl className="space-y-2.5 text-sm">
        <div className="flex items-start justify-between gap-3">
          <dt className="pt-0.5 text-muted-foreground">المجموع الفرعي</dt>
          <dd>
            <PriceLines cents={subtotalCents} sypRate={sypRate} />
          </dd>
        </div>
        <div className="flex items-start justify-between gap-3">
          <dt className="pt-0.5 text-muted-foreground">الشحن</dt>
          <dd>
            {!shippingKnown ? (
              <span className="text-sm text-muted-foreground">—</span>
            ) : freeShippingApplied || shippingFeeCents === 0 ? (
              <span className="inline-flex items-center gap-1 text-sm font-bold text-brand">
                مجاني
                {freeShippingApplied && (
                  <span className="sr-only"> (تخطّى حد الشحن المجاني)</span>
                )}
              </span>
            ) : (
              <PriceLines cents={shippingFeeCents} sypRate={sypRate} />
            )}
          </dd>
        </div>
        <div className="mt-1 flex items-end justify-between gap-3 border-t border-border pt-3">
          <dt className="pb-1 text-base font-extrabold">الإجمالي</dt>
          <dd>
            <PriceLines cents={totalCents} sypRate={sypRate} strong />
          </dd>
        </div>
      </dl>
    </div>
  );
}
