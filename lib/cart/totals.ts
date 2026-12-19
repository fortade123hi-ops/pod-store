import type { CartItem } from "@/lib/cart/types";
import type { StoreSettings } from "@/lib/catalog/types";

export function getCartLineTotalCents(item: CartItem): number {
  return item.unitPriceCents * item.quantity;
}

export function getCartSubtotalCents(items: CartItem[]): number {
  return items.reduce(
    (total, item) => total + getCartLineTotalCents(item),
    0,
  );
}

export function getCartCount(items: CartItem[]): number {
  return items.reduce((total, item) => total + item.quantity, 0);
}

export type CartTotals = {
  subtotalCents: number;
  shippingFeeCents: number;
  totalCents: number;
  /** True when the subtotal reached the free-shipping threshold. */
  freeShippingApplied: boolean;
  /** How much more is needed for free shipping, or `null` when not applicable. */
  amountToFreeShippingCents: number | null;
};

type ShippingSettings = Pick<
  StoreSettings,
  "shippingFeeCents" | "freeShippingThresholdCents"
>;

/**
 * Display-side mirror of the shipping rule inside `place_order`:
 * shipping is free when a threshold is configured and the subtotal reaches
 * it; otherwise the flat fee applies. The RPC recomputes everything from the
 * database — these numbers are for the UI only.
 */
export function getCartTotals(
  items: CartItem[],
  settings: ShippingSettings | null,
): CartTotals {
  const subtotalCents = getCartSubtotalCents(items);
  const threshold = settings?.freeShippingThresholdCents ?? null;
  const freeShippingApplied =
    threshold != null && subtotalCents >= threshold;
  const shippingFeeCents = settings
    ? freeShippingApplied
      ? 0
      : settings.shippingFeeCents
    : 0;
  const amountToFreeShippingCents =
    threshold != null && !freeShippingApplied && subtotalCents > 0
      ? Math.max(0, threshold - subtotalCents)
      : null;

  return {
    subtotalCents,
    shippingFeeCents,
    totalCents: subtotalCents + shippingFeeCents,
    freeShippingApplied,
    amountToFreeShippingCents,
  };
}
