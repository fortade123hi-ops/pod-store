import "server-only";

import { PAYMENT_METHOD_LABELS } from "@/lib/orders/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  escapeTelegramHtml,
  isTelegramConfigured,
  sendTelegramMessage,
} from "./client";

/**
 * Instant Telegram alerts for store events (new order, new contact message).
 *
 * Every function is best-effort: it never throws, so a Telegram outage or a
 * missing configuration can never break checkout or the contact form.
 */

const ALERT_TIMEOUT_MS = 6_000;
const LOW_STOCK_THRESHOLD = 5;

function formatUsd(cents: number): string {
  return `$${(Math.round(cents) / 100).toFixed(2)}`;
}

function logFailure(event: string, error: string): void {
  console.error(`[telegram] ${event} alert failed: ${error}`);
}

/* ------------------------------------------------------------------ */
/* New order                                                           */
/* ------------------------------------------------------------------ */

export async function notifyNewOrder(orderId: string): Promise<void> {
  if (!isTelegramConfigured()) return;
  try {
    const supabase = createAdminClient();

    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_name, customer_phone, city, address_line, notes, subtotal, shipping_fee, total, payment_method, deposit_amount, remaining_amount, payment_reference, status, created_at",
      )
      .eq("id", orderId)
      .maybeSingle();
    if (orderError || !order) {
      logFailure("new order", orderError?.message ?? "order not found");
      return;
    }

    const { data: itemRows } = await supabase
      .from("order_items")
      .select(
        "product_title, color_name, size, quantity, unit_price, line_total, kind, product_id",
      )
      .eq("order_id", orderId)
      .order("created_at", { ascending: true });
    const items = itemRows ?? [];

    // Low-stock variants for the products in this order (after stock decrement).
    const productIds = [
      ...new Set(
        items
          .map((item) => item.product_id)
          .filter((id): id is string => typeof id === "string" && id.length > 0),
      ),
    ];
    const lowStockLines: string[] = [];
    if (productIds.length > 0) {
      const [variantsRes, productsRes, colorsRes] = await Promise.all([
        supabase
          .from("product_variants")
          .select("product_id, color_id, size, stock_quantity")
          .in("product_id", productIds)
          .eq("is_active", true)
          .lte("stock_quantity", LOW_STOCK_THRESHOLD)
          .order("stock_quantity", { ascending: true }),
        supabase.from("products").select("id, title").in("id", productIds),
        supabase.from("product_colors").select("id, name"),
      ]);
      const productTitles = new Map(
        (productsRes.data ?? []).map((product) => [product.id, product.title]),
      );
      const colorNames = new Map(
        (colorsRes.data ?? []).map((color) => [color.id, color.name]),
      );
      for (const variant of variantsRes.data ?? []) {
        lowStockLines.push(
          `• ${escapeTelegramHtml(productTitles.get(variant.product_id) ?? "منتج")} / ${escapeTelegramHtml(colorNames.get(variant.color_id) ?? "")} / ${escapeTelegramHtml(variant.size)}: <b>${variant.stock_quantity}</b>`,
        );
      }
    }

    const lines: string[] = [];
    lines.push("🛒 <b>طلب جديد!</b>");
    lines.push(`<code>${escapeTelegramHtml(order.order_number)}</code>`);
    lines.push(
      `👤 ${escapeTelegramHtml(order.customer_name)} · 📞 ${escapeTelegramHtml(order.customer_phone)}`,
    );
    lines.push(
      `📍 ${escapeTelegramHtml(order.city)}${order.address_line ? ` — ${escapeTelegramHtml(order.address_line)}` : ""}`,
    );
    if (order.notes) {
      lines.push(`📝 ${escapeTelegramHtml(order.notes.slice(0, 300))}`);
    }
    lines.push(
      `💰 الإجمالي: <b>${formatUsd(order.total)}</b> (${escapeTelegramHtml(PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method)})`,
    );
    if (order.payment_method === "sham_cash") {
      lines.push(
        `💳 العربون المطلوب: <b>${formatUsd(order.deposit_amount)}</b> · الباقي عند الاستلام: ${formatUsd(order.remaining_amount)}`,
      );
      if (order.payment_reference) {
        lines.push(
          `🔖 رقم عملية التحويل: <code>${escapeTelegramHtml(order.payment_reference)}</code>`,
        );
      }
    }
    if (items.length > 0) {
      lines.push("", "<b>المنتجات:</b>");
      for (const item of items) {
        const custom = item.kind === "custom" ? " (تصميم خاص)" : "";
        lines.push(
          `• ${escapeTelegramHtml(item.product_title)}${custom} — ${escapeTelegramHtml(item.color_name)} / ${escapeTelegramHtml(item.size)} × ${item.quantity} — ${formatUsd(item.line_total)}`,
        );
      }
    }
    if (lowStockLines.length > 0) {
      lines.push("", "⚠️ <b>مخزون منخفض بعد هذا الطلب:</b>");
      lines.push(...lowStockLines.slice(0, 10));
    }

    const sent = await sendTelegramMessage({
      text: lines.join("\n"),
      timeoutMs: ALERT_TIMEOUT_MS,
    });
    if (sent.ok) {
      console.log(
        `[telegram] new order alert sent for ${order.order_number} (message ${sent.message_id})`,
      );
    } else {
      logFailure("new order", sent.error);
    }
  } catch (error) {
    logFailure(
      "new order",
      error instanceof Error ? error.message : String(error),
    );
  }
}

/* ------------------------------------------------------------------ */
/* New review                                                          */
/* ------------------------------------------------------------------ */

export async function notifyNewReview(input: {
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  productId: string | null;
}): Promise<void> {
  if (!isTelegramConfigured()) return;
  try {
    let productTitle: string | null = null;
    if (input.productId) {
      try {
        const supabase = createAdminClient();
        const { data: product } = await supabase
          .from("products")
          .select("title")
          .eq("id", input.productId)
          .maybeSingle();
        productTitle = product?.title ?? null;
      } catch {
        // Product lookup is optional; still send the alert without it.
      }
    }

    const stars = "⭐".repeat(Math.max(1, Math.min(5, input.rating)));
    const lines: string[] = [];
    lines.push("🌟 <b>تقييم جديد بانتظار المراجعة</b>");
    lines.push(`👤 ${escapeTelegramHtml(input.authorName)} — ${stars} (${input.rating}/5)`);
    lines.push(
      productTitle
        ? `👕 المنتج: ${escapeTelegramHtml(productTitle)}`
        : "🏬 تقييم عام عن المتجر",
    );
    if (input.title) {
      lines.push(`📌 ${escapeTelegramHtml(input.title.slice(0, 120))}`);
    }
    lines.push(
      "",
      `💬 ${escapeTelegramHtml(input.body.slice(0, 600))}${input.body.length > 600 ? "…" : ""}`,
    );
    lines.push("", "راجعه من لوحة التحكم: /admin/reviews");

    const sent = await sendTelegramMessage({
      text: lines.join("\n"),
      timeoutMs: ALERT_TIMEOUT_MS,
    });
    if (sent.ok) {
      console.log(
        `[telegram] new review alert sent (message ${sent.message_id})`,
      );
    } else {
      logFailure("new review", sent.error);
    }
  } catch (error) {
    logFailure(
      "new review",
      error instanceof Error ? error.message : String(error),
    );
  }
}

/* ------------------------------------------------------------------ */
/* New contact message                                                 */
/* ------------------------------------------------------------------ */

export async function notifyNewContactMessage(input: {
  name: string;
  email: string | null;
  phone: string | null;
  subject: string | null;
  message: string;
}): Promise<void> {
  if (!isTelegramConfigured()) return;
  try {
    const lines: string[] = [];
    lines.push("✉️ <b>رسالة تواصل جديدة</b>");
    lines.push(`👤 ${escapeTelegramHtml(input.name)}`);
    const contactBits = [
      input.email ? `📧 ${escapeTelegramHtml(input.email)}` : null,
      input.phone ? `📞 ${escapeTelegramHtml(input.phone)}` : null,
    ].filter(Boolean);
    if (contactBits.length > 0) lines.push(contactBits.join(" · "));
    if (input.subject) {
      lines.push(`📌 ${escapeTelegramHtml(input.subject)}`);
    }
    lines.push(
      "",
      `💬 ${escapeTelegramHtml(input.message.slice(0, 800))}${input.message.length > 800 ? "…" : ""}`,
    );

    const sent = await sendTelegramMessage({
      text: lines.join("\n"),
      timeoutMs: ALERT_TIMEOUT_MS,
    });
    if (sent.ok) {
      console.log(
        `[telegram] contact message alert sent (message ${sent.message_id})`,
      );
    } else {
      logFailure("contact message", sent.error);
    }
  } catch (error) {
    logFailure(
      "contact message",
      error instanceof Error ? error.message : String(error),
    );
  }
}
