"use server";

import { isAleppoCity } from "@/lib/constants";
import { normalizePhone } from "@/lib/format";
import {
  RATE_LIMIT_MESSAGES,
  checkTrackRateLimit,
} from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TrackOrderResult } from "@/lib/track/types";
import {
  buildPhoneVariants,
  extractTrackFieldErrors,
  trackOrderSchema,
} from "@/lib/track/validation";

const NOT_FOUND_MESSAGE =
  "لم نعثر على طلب مطابق لرقم الطلب ورقم الهاتف المُدخلين. يرجى التأكد من البيانات والمحاولة مرة أخرى.";
const UNAVAILABLE_MESSAGE =
  "تعذّر التحقق من حالة الطلب حالياً. يرجى المحاولة بعد قليل أو التواصل معنا عبر صفحة التواصل.";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Public order tracking.
 *
 * Requires BOTH the order number and the phone used at checkout, verified
 * server-side. The service-role client is needed because `orders` and
 * `order_items` are only readable by their authenticated owner (or an admin).
 * A single generic "not found" response is returned for a missing order and
 * for a wrong phone, so the action never reveals whether an order number
 * exists. Errors are returned as data so the client form keeps its input.
 */
export async function trackOrderAction(
  _prevState: TrackOrderResult | null,
  formData: FormData,
): Promise<TrackOrderResult> {
  const parsed = trackOrderSchema.safeParse({
    order_number: readString(formData, "order_number"),
    phone: readString(formData, "phone"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة أدناه.",
      fieldErrors: extractTrackFieldErrors(parsed.error),
    };
  }

  const limit = await checkTrackRateLimit({
    orderNumber: parsed.data.order_number,
  });
  if (!limit.allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGES.track };
  }

  let supabase: ReturnType<typeof createAdminClient>;
  try {
    supabase = createAdminClient();
  } catch (error) {
    console.error(
      "[track] admin client is not configured:",
      error instanceof Error ? error.message : error,
    );
    return { status: "error", message: UNAVAILABLE_MESSAGE };
  }

  try {
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        "id, order_number, status, customer_phone, city, total, tracking_number, created_at",
      )
      .eq("order_number", parsed.data.order_number)
      .maybeSingle();

    if (orderError) {
      console.error(
        "[track] failed to load order:",
        orderError.code ?? "unknown",
        orderError.message,
      );
      return { status: "error", message: UNAVAILABLE_MESSAGE };
    }

    if (!order) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }

    const allowedPhones = new Set(buildPhoneVariants(parsed.data.phone));
    const storedPhone = normalizePhone(order.customer_phone);
    if (!allowedPhones.has(storedPhone)) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }

    const { data: itemRows, error: itemsError } = await supabase
      .from("order_items")
      .select(
        "id, kind, product_title, garment_type, color_name, color_hex, size, quantity, line_total",
      )
      .eq("order_id", order.id)
      .order("created_at", { ascending: true });

    if (itemsError) {
      console.error(
        "[track] failed to load order items:",
        itemsError.code ?? "unknown",
        itemsError.message,
      );
    }

    const items = (itemRows ?? []).map((item) => ({
      id: item.id,
      kind: item.kind,
      productTitle: item.product_title,
      garmentType: item.garment_type,
      colorName: item.color_name,
      colorHex: item.color_hex,
      size: item.size,
      quantity: item.quantity,
      lineTotalCents: item.line_total,
    }));

    return {
      status: "success",
      order: {
        orderNumber: order.order_number,
        status: order.status,
        createdAt: order.created_at,
        city: order.city,
        isAleppo: isAleppoCity(order.city),
        trackingNumber: order.tracking_number,
        totalCents: order.total,
        itemCount: items.reduce((total, item) => total + item.quantity, 0),
        items,
      },
    };
  } catch (error) {
    console.error(
      "[track] unexpected error while tracking order:",
      error instanceof Error ? error.message : error,
    );
    return { status: "error", message: UNAVAILABLE_MESSAGE };
  }
}
