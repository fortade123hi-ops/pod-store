import type { StoreSettings } from "@/lib/catalog/types";

/**
 * Sham Cash deposit helpers shared by checkout display, provider config and
 * the confirmation screen. The authoritative split is always computed again
 * inside `place_order`; these helpers mirror its half-up rounding so the
 * client preview matches the server.
 */

export const DEFAULT_SHAM_CASH_DEPOSIT_PERCENT = 20;

export const DEFAULT_SHAM_CASH_INSTRUCTIONS =
  "حوّل مبلغ العربون عبر تطبيق شام كاش إلى رقم الحساب أدناه، ثم أدخل رقم عملية التحويل إن توفّر. سنتواصل معك لتأكيد استلام العربون قبل بدء التجهيز.";

export function isValidDepositPercent(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= 100
  );
}

export function isShamCashConfigured(
  settings: StoreSettings | null | undefined,
): boolean {
  if (!settings?.shamCashEnabled) return false;
  if (!isValidDepositPercent(settings.shamCashDepositPercent)) return false;
  return (
    Boolean(settings.shamCashAccountNumber?.trim()) &&
    Boolean(settings.shamCashAccountName?.trim())
  );
}

/** Split a USD-cents total into upfront deposit + cash-on-delivery balance. */
export function calculateShamCashSplit(
  totalCents: number,
  depositPercent: number,
): { depositCents: number; remainingCents: number } {
  const safeTotal = Math.max(0, Math.round(totalCents));
  const safePercent = Math.min(100, Math.max(1, Math.round(depositPercent)));
  // Exact integer half-up rounding, matching Postgres round(total * pct / 100.0).
  const depositCents = Math.floor((safeTotal * safePercent + 50) / 100);
  return {
    depositCents,
    remainingCents: safeTotal - depositCents,
  };
}
