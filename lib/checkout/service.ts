import "server-only";

import { getCheckoutProvider } from "@/lib/checkout/providers";
import { normalizeRpcErrorCode } from "@/lib/checkout/errors";
import type {
  CheckoutCustomer,
  CheckoutLine,
  OrderSummary,
  PaymentMethod,
  PlaceOrderPayload,
} from "@/lib/checkout/types";
import { orderSummarySchema } from "@/lib/checkout/validation";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

export type PlaceOrderServiceResult =
  | {
      ok: true;
      order: OrderSummary;
      /** In-app confirmation path (or an external URL for future gateways). */
      redirectTo: string;
      providerId: PaymentMethod;
    }
  | {
      ok: false;
      /** Error code raised by `place_order` or detected by the service. */
      code: string;
    };

export type PlaceOrderInput = {
  customer: CheckoutCustomer;
  lines: CheckoutLine[];
  /** Provider id from the form (`cod` / `sham_cash`). */
  paymentMethod: string;
  /** Optional Sham Cash transfer reference entered at checkout. */
  paymentReference?: string;
};

/**
 * Payment-agnostic order placement.
 *
 * 1. Resolve the payment provider and let it turn cart lines into the
 *    `place_order` item contract.
 * 2. Call the `place_order` RPC with the buyer's request-scoped Supabase
 *    client (so anonymous/authenticated sessions work, RLS applies).
 * 3. Let the provider run its post-order hook (e.g. hosted payment session for
 *    future gateways) and decide where the browser goes next.
 *
 * All amounts, stock checks and shipping are computed inside Postgres — the
 * client only supplies identifiers and quantities.
 */
export async function placeOrder(
  input: PlaceOrderInput,
): Promise<PlaceOrderServiceResult> {
  const provider = getCheckoutProvider(input.paymentMethod);
  if (!provider) return { ok: false, code: "unsupported_payment_method" };

  let supabase;
  try {
    supabase = await createClient();
  } catch (error) {
    console.error(
      "[checkout] Supabase client unavailable:",
      error instanceof Error ? error.message : error,
    );
    return { ok: false, code: "store_not_configured" };
  }

  const payload: PlaceOrderPayload = {
    customer: input.customer,
    payment_method: provider.id,
    ...(input.paymentReference
      ? { payment_reference: input.paymentReference }
      : {}),
    items: provider.buildItems(input.lines),
  };

  let data: Json | null;
  let error: { message?: string; code?: string } | null;
  try {
    const response = await supabase.rpc("place_order", {
      p_payload: payload as unknown as Json,
    });
    data = response.data;
    error = response.error;
  } catch (requestError) {
    console.error(
      "[checkout] place_order request failed:",
      requestError instanceof Error ? requestError.message : requestError,
    );
    return { ok: false, code: "unexpected_response" };
  }

  if (error) {
    const code = normalizeRpcErrorCode(error.message) || "unexpected_response";
    console.error(
      "[checkout] place_order failed:",
      error.code ?? "unknown",
      code,
    );
    return { ok: false, code };
  }

  const parsed = orderSummarySchema.safeParse(data);
  if (!parsed.success) {
    console.error("[checkout] unexpected place_order response");
    return { ok: false, code: "unexpected_response" };
  }
  const order = parsed.data;

  let redirectTo: string | undefined;
  if (provider.afterOrderCreated) {
    try {
      const hookResult = await provider.afterOrderCreated({ order, supabase });
      redirectTo = hookResult?.redirectTo;
    } catch (hookError) {
      // The order already exists; fall back to the in-app confirmation page.
      console.error(
        "[checkout] provider afterOrderCreated failed:",
        hookError instanceof Error ? hookError.message : hookError,
      );
    }
  }

  return {
    ok: true,
    order,
    redirectTo: redirectTo ?? provider.confirmationPath(order),
    providerId: provider.id,
  };
}
