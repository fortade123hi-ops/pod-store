import type { CheckoutLine, PlaceOrderItem } from "@/lib/checkout/types";
import type { CheckoutProvider } from "@/lib/checkout/providers/types";

function toPlaceOrderItem(line: CheckoutLine): PlaceOrderItem {
  if (line.kind === "ready_made") {
    return {
      kind: "ready_made",
      variant_id: line.variant_id,
      quantity: line.quantity,
    };
  }
  return {
    kind: "custom",
    variant_id: line.variant_id,
    quantity: line.quantity,
    design_id: line.design_id,
    design_snapshot: line.design_snapshot,
    files: line.files,
  };
}

/**
 * Cash on Delivery: the order is created as `pending` / `unpaid` and the
 * customer pays the courier. Enabled through `store_settings.cod_enabled`.
 */
export const codProvider: CheckoutProvider = {
  id: "cod",
  label: "الدفع عند الاستلام",
  description:
    "ادفع نقداً لمندوب التوصيل عند وصول طلبك. سنتصل بك هاتفياً لتأكيد الطلب قبل التجهيز.",
  isEnabled: (settings) => settings?.codEnabled === true,
  buildItems: (lines) => lines.map(toPlaceOrderItem),
  buildOption: () => ({
    id: "cod",
    label: codProvider.label,
    description: codProvider.description,
  }),
  confirmationPath: () => "/checkout/success",
};
