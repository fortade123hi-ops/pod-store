"use server";

import { updateTag } from "next/cache";
import { recordOrderPlacedEvent } from "@/lib/analytics/server";
import { ANALYTICS_ID_PATTERN } from "@/lib/analytics/shared";
import { CATALOG_CACHE_TAG, getCatalog } from "@/lib/catalog/queries";
import { describePlaceOrderError } from "@/lib/checkout/errors";
import { getCheckoutProvider } from "@/lib/checkout/providers";
import { placeOrder } from "@/lib/checkout/service";
import type { PlaceOrderActionResult } from "@/lib/checkout/types";
import {
  RATE_LIMIT_MESSAGES,
  checkCheckoutRateLimit,
} from "@/lib/security/rate-limit";
import { notifyNewOrder } from "@/lib/telegram/notifications";
import { runAfterResponse } from "@/lib/utils/after";
import {
  checkoutFormSchema,
  extractFieldErrors,
  parseCheckoutLinesJson,
} from "@/lib/checkout/validation";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Validate the checkout form + serialized cart lines and place the order via
 * the checkout service. Returns a typed result (never throws for expected
 * failures) so the client form can show inline field errors or a summary
 * message. Amounts are always recomputed by `place_order`.
 */
export async function placeOrderAction(
  formData: FormData,
): Promise<PlaceOrderActionResult> {
  const parsedForm = checkoutFormSchema.safeParse({
    name: readString(formData, "name"),
    phone: readString(formData, "phone"),
    city: readString(formData, "city"),
    address: readString(formData, "address"),
    notes: readString(formData, "notes"),
    payment_reference: readString(formData, "payment_reference"),
  });

  if (!parsedForm.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة أدناه.",
      fieldErrors: extractFieldErrors(parsedForm.error),
    };
  }

  const linesResult = parseCheckoutLinesJson(formData.get("lines"));
  if (!linesResult.ok) {
    return {
      status: "error",
      code: "invalid_cart",
      message: describePlaceOrderError("invalid_cart").message,
    };
  }

  const limit = await checkCheckoutRateLimit({
    phone: parsedForm.data.phone,
  });
  if (!limit.allowed) {
    return {
      status: "error",
      code: "rate_limited",
      message: RATE_LIMIT_MESSAGES.checkout,
    };
  }

  const paymentMethod = readString(formData, "payment_method").trim() || "cod";

  // Fail fast when the store is configured but the provider is switched off.
  // When the catalog itself cannot be read we still attempt the RPC, which
  // re-checks everything authoritatively.
  const catalog = await getCatalog();
  if (catalog.ok) {
    const settings = catalog.data.settings;
    const provider = getCheckoutProvider(paymentMethod);
    if (!settings) {
      return {
        status: "error",
        code: "store_not_configured",
        message: describePlaceOrderError("store_not_configured").message,
      };
    }
    if (!provider || !provider.isEnabled(settings)) {
      return {
        status: "error",
        code: "unsupported_payment_method",
        message: describePlaceOrderError("unsupported_payment_method").message,
      };
    }
  }

  const notes = parsedForm.data.notes;
  const paymentReference =
    paymentMethod === "sham_cash"
      ? parsedForm.data.payment_reference || undefined
      : undefined;
  const customer = {
    name: parsedForm.data.name,
    phone: parsedForm.data.phone,
    city: parsedForm.data.city,
    address: parsedForm.data.address,
    ...(notes ? { notes } : {}),
  };
  const result = await placeOrder({
    customer,
    lines: linesResult.lines,
    paymentMethod,
    ...(paymentReference ? { paymentReference } : {}),
  });

  if (!result.ok) {
    const described = describePlaceOrderError(result.code);
    return {
      status: "error",
      code: result.code,
      message: described.message,
      ...(described.fieldErrors ? { fieldErrors: described.fieldErrors } : {}),
    };
  }

  // Stock was decremented: expire the cached catalog immediately so product
  // pages and checkout show fresh stock on the next page view.
  updateTag(CATALOG_CACHE_TAG);

  // Best-effort instant Telegram alert after the response is sent; never
  // throws or blocks checkout.
  runAfterResponse(() => notifyNewOrder(result.order.id));

  // Server-authoritative funnel step: anonymous `order_placed` event written
  // only after `place_order` succeeded (idempotent per order, never throws).
  const visitorId = readString(formData, "analytics_visitor_id").trim();
  const sessionId = readString(formData, "analytics_session_id").trim();
  if (
    ANALYTICS_ID_PATTERN.test(visitorId) &&
    ANALYTICS_ID_PATTERN.test(sessionId)
  ) {
    const totalQuantity = linesResult.lines.reduce(
      (sum, line) => sum + line.quantity,
      0,
    );
    const analyticsInput = {
      orderId: result.order.id,
      visitorId,
      sessionId,
      totalCents: Math.min(10_000_000, Math.max(0, Math.round(result.order.total))),
      quantity: Math.min(1000, Math.max(1, Math.round(totalQuantity))),
    };
    runAfterResponse(async () => {
      await recordOrderPlacedEvent(analyticsInput);
    });
  }

  return {
    status: "success",
    order: result.order,
    customer,
    redirectTo: result.redirectTo,
  };
}
