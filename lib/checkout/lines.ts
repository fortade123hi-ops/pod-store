import { MAX_ITEM_QUANTITY } from "@/lib/cart/constants";
import type { CartItem } from "@/lib/cart/types";
import type { CheckoutLine } from "@/lib/checkout/types";

/**
 * Convert localStorage cart lines into the minimal, validated line shape that
 * the checkout action accepts. Display-only fields are dropped and quantities
 * are clamped to the per-line maximum enforced by `place_order`.
 */
export function toCheckoutLines(items: CartItem[]): CheckoutLine[] {
  return items.map((item) => {
    const quantity = Math.max(
      1,
      Math.min(MAX_ITEM_QUANTITY, Math.floor(item.quantity)),
    );

    if (item.kind === "ready_made") {
      return {
        kind: "ready_made",
        variant_id: item.variantId,
        quantity,
        title: item.title,
      };
    }

    return {
      kind: "custom",
      variant_id: item.variantId,
      quantity,
      title: item.title,
      design_id: item.designId,
      design_snapshot: item.designSnapshot,
      files: item.files,
    };
  });
}

/** Serialise cart lines for the hidden `lines` field of the checkout form. */
export function serializeCheckoutLines(items: CartItem[]): string {
  return JSON.stringify(toCheckoutLines(items));
}
