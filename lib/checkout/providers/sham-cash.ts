import type { CheckoutLine, PlaceOrderItem } from "@/lib/checkout/types";
import type { CheckoutProvider } from "@/lib/checkout/providers/types";
import {
  DEFAULT_SHAM_CASH_DEPOSIT_PERCENT,
  isShamCashConfigured,
  isValidDepositPercent,
} from "@/lib/checkout/sham-cash";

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
 * Sham Cash: the customer pays a configurable deposit (default 20%) upfront
 * to the store's Sham Cash account and the remainder cash on delivery.
 * Enabled only when `store_settings.sham_cash_enabled` is true and the
 * destination account number + name are configured.
 */
export const shamCashProvider: CheckoutProvider = {
  id: "sham_cash",
  label: "شام كاش (عربون مقدّم)",
  description:
    "ادفع العربون عبر شام كاش الآن، والباقي نقداً عند الاستلام.",
  isEnabled: (settings) => isShamCashConfigured(settings),
  buildItems: (lines) => lines.map(toPlaceOrderItem),
  buildOption: (settings) => {
    const percent = isValidDepositPercent(settings?.shamCashDepositPercent)
      ? settings.shamCashDepositPercent
      : DEFAULT_SHAM_CASH_DEPOSIT_PERCENT;
    return {
      id: "sham_cash",
      label: shamCashProvider.label,
      description: `ادفع ${percent}% من قيمة الطلب عبر شام كاش الآن، والباقي نقداً عند الاستلام.`,
      depositPercent: percent,
      accountNumber: settings?.shamCashAccountNumber?.trim() || null,
      accountName: settings?.shamCashAccountName?.trim() || null,
      instructions: settings?.shamCashInstructions?.trim() || null,
    };
  },
  confirmationPath: () => "/checkout/success",
};
