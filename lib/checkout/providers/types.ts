import type { SupabaseClient } from "@supabase/supabase-js";
import type { StoreSettings } from "@/lib/catalog/types";
import type {
  CheckoutLine,
  CheckoutProviderOption,
  OrderSummary,
  PaymentMethod,
  PlaceOrderItem,
} from "@/lib/checkout/types";
import type { Database } from "@/types/database";

export type CheckoutProviderContext = {
  order: OrderSummary;
  /** Request-scoped Supabase client (the buyer's session). */
  supabase: SupabaseClient<Database>;
};

/**
 * Payment provider abstraction for the checkout service layer.
 *
 * Cash on Delivery is the first implementation. Future gateways (Stripe,
 * local wallets/banks) plug in by adding a provider here, extending the
 * `payment_method` enum + `place_order` in SQL, and optionally using
 * `afterOrderCreated` to create a hosted payment session.
 */
export interface CheckoutProvider {
  /** Matches `orders.payment_method` and `place_order`'s `payment_method`. */
  id: PaymentMethod;
  label: string;
  description: string;
  /** Whether the store currently offers this provider. */
  isEnabled(settings: StoreSettings | null): boolean;
  /** Convert validated checkout lines into `place_order` items. */
  buildItems(lines: CheckoutLine[]): PlaceOrderItem[];
  /** Serializable option shown in the checkout form for current settings. */
  buildOption(settings: StoreSettings | null): CheckoutProviderOption;
  /**
   * Optional hook that runs after `place_order` succeeds — e.g. create a
   * Stripe Checkout Session and return its hosted URL. Return `{ redirectTo }`
   * to send the browser to an external payment page; omit it to fall back to
   * `confirmationPath(order)`.
   */
  afterOrderCreated?(
    context: CheckoutProviderContext,
  ): Promise<{ redirectTo?: string } | void>;
  /** In-app confirmation route for orders confirmed synchronously (COD). */
  confirmationPath(order: OrderSummary): string;
}
