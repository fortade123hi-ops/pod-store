import type { StoreSettings } from "@/lib/catalog/types";
import { codProvider } from "@/lib/checkout/providers/cod";
import { shamCashProvider } from "@/lib/checkout/providers/sham-cash";
import type { CheckoutProvider } from "@/lib/checkout/providers/types";

/**
 * Registered payment providers in display order. Add new gateways here once
 * their server hook (e.g. Stripe Checkout Session) is implemented.
 */
const PROVIDERS: readonly CheckoutProvider[] = [codProvider, shamCashProvider];

export function getCheckoutProvider(
  id: string | null | undefined,
): CheckoutProvider | null {
  if (!id) return null;
  return PROVIDERS.find((provider) => provider.id === id) ?? null;
}

/** Providers the store currently offers, given its settings. */
export function getEnabledProviders(
  settings: StoreSettings | null,
): CheckoutProvider[] {
  return PROVIDERS.filter((provider) => provider.isEnabled(settings));
}
