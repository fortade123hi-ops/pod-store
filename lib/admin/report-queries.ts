import "server-only";

import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/orders/labels";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Privileged read-only sales reports for the admin dashboard.
 *
 * Uses the service-role client (bypasses RLS). Pages MUST verify the caller
 * with `requireAdminPage()` before calling into this module.
 */

const PAGE_SIZE = 1000;
const MAX_PAGES = 200; // safety cap (200k rows per table)
const RECENT_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const TOP_PRODUCTS_LIMIT = 12;

type PageResult<T> = {
  data: T[] | null;
  error: { message: string } | null;
};

async function fetchAllPages<T>(
  context: string,
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const from = page * PAGE_SIZE;
    const { data, error } = await fetchPage(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error(`[admin/report-queries] ${context}: ${error.message}`);
      throw new Error("تعذر تحميل بيانات التقرير من قاعدة البيانات.");
    }
    const batch = data ?? [];
    rows.push(...batch);
    if (batch.length < PAGE_SIZE) return rows;
  }
  console.warn(
    `[admin/report-queries] ${context}: stopped at ${MAX_PAGES * PAGE_SIZE} rows`,
  );
  return rows;
}

export type AdminReportProductRow = {
  productTitle: string;
  kind: "ready_made" | "custom";
  units: number;
  orders: number;
  salesCents: number;
};

export type AdminReportSummary = {
  generatedAt: string;
  orders: {
    total: number;
    /** Orders that are not cancelled. */
    active: number;
    cancelled: number;
    byStatus: Record<OrderStatus, number>;
    byPaymentStatus: Record<PaymentStatus, number>;
    byPaymentMethod: Record<
      PaymentMethod,
      { count: number; totalCents: number }
    >;
    /** Sum of totals for non-cancelled orders. */
    activeValueCents: number;
    /** Sum of totals for non-cancelled orders marked paid. */
    paidValueCents: number;
    averageActiveOrderCents: number;
    last30DaysCount: number;
    /** Sum of totals for non-cancelled orders created in the last 30 days. */
    last30DaysValueCents: number;
  };
  items: {
    byKind: Record<"ready_made" | "custom", { units: number; salesCents: number }>;
    topProducts: AdminReportProductRow[];
  };
};

function emptyStatusCounts(): Record<OrderStatus, number> {
  return Object.fromEntries(
    ORDER_STATUSES.map((status) => [status, 0]),
  ) as Record<OrderStatus, number>;
}

function emptyPaymentCounts(): Record<PaymentStatus, number> {
  return Object.fromEntries(
    PAYMENT_STATUSES.map((status) => [status, 0]),
  ) as Record<PaymentStatus, number>;
}

function emptyMethodTotals(): Record<
  PaymentMethod,
  { count: number; totalCents: number }
> {
  return Object.fromEntries(
    PAYMENT_METHODS.map((method) => [method, { count: 0, totalCents: 0 }]),
  ) as Record<PaymentMethod, { count: number; totalCents: number }>;
}

/**
 * Store-wide sales summary: order counts/values by status/payment, plus item
 * sales grouped by product and by item kind (ready-made vs custom).
 * All aggregates are computed over every order; item/product figures exclude
 * items belonging to cancelled orders.
 */
export async function getAdminReportSummary(): Promise<AdminReportSummary> {
  const supabase = createAdminClient();

  const [orderRows, itemRows] = await Promise.all([
    fetchAllPages("orders", (from, to) =>
      supabase
        .from("orders")
        .select(
          "id, status, payment_method, payment_status, total, created_at",
        )
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
    fetchAllPages("order items", (from, to) =>
      supabase
        .from("order_items")
        .select("order_id, kind, product_title, quantity, line_total")
        .order("created_at", { ascending: true })
        .order("id", { ascending: true })
        .range(from, to),
    ),
  ]);

  const byStatus = emptyStatusCounts();
  const byPaymentStatus = emptyPaymentCounts();
  const byPaymentMethod = emptyMethodTotals();
  const activeOrderIds = new Set<string>();

  let active = 0;
  let cancelled = 0;
  let activeValueCents = 0;
  let paidValueCents = 0;
  let last30DaysCount = 0;
  let last30DaysValueCents = 0;

  const cutoff = Date.now() - RECENT_WINDOW_MS;

  for (const order of orderRows) {
    if (order.status in byStatus) byStatus[order.status] += 1;
    if (order.payment_status in byPaymentStatus) {
      byPaymentStatus[order.payment_status] += 1;
    }

    if (order.status === "cancelled") {
      cancelled += 1;
      continue;
    }

    active += 1;
    activeOrderIds.add(order.id);
    const total = Math.max(0, order.total);
    activeValueCents += total;

    if (order.payment_status === "paid") {
      paidValueCents += total;
    }

    if (order.payment_method in byPaymentMethod) {
      const bucket = byPaymentMethod[order.payment_method];
      bucket.count += 1;
      bucket.totalCents += total;
    }

    const createdAt = new Date(order.created_at).getTime();
    if (Number.isFinite(createdAt) && createdAt >= cutoff) {
      last30DaysCount += 1;
      last30DaysValueCents += total;
    }
  }

  const byKind: AdminReportSummary["items"]["byKind"] = {
    ready_made: { units: 0, salesCents: 0 },
    custom: { units: 0, salesCents: 0 },
  };

  const products = new Map<
    string,
    {
      productTitle: string;
      kind: "ready_made" | "custom";
      units: number;
      salesCents: number;
      orderIds: Set<string>;
    }
  >();

  for (const item of itemRows) {
    if (!activeOrderIds.has(item.order_id)) continue;
    if (item.kind !== "ready_made" && item.kind !== "custom") continue;

    const units = Math.max(0, item.quantity);
    const salesCents = Math.max(0, item.line_total);

    byKind[item.kind].units += units;
    byKind[item.kind].salesCents += salesCents;

    const title = item.product_title.trim() || "منتج بدون عنوان";
    const key = `${item.kind}::${title}`;
    let group = products.get(key);
    if (!group) {
      group = {
        productTitle: title,
        kind: item.kind,
        units: 0,
        salesCents: 0,
        orderIds: new Set<string>(),
      };
      products.set(key, group);
    }
    group.units += units;
    group.salesCents += salesCents;
    group.orderIds.add(item.order_id);
  }

  const topProducts: AdminReportProductRow[] = Array.from(products.values())
    .sort(
      (a, b) =>
        b.salesCents - a.salesCents ||
        b.units - a.units ||
        a.productTitle.localeCompare(b.productTitle, "ar"),
    )
    .slice(0, TOP_PRODUCTS_LIMIT)
    .map((group) => ({
      productTitle: group.productTitle,
      kind: group.kind,
      units: group.units,
      orders: group.orderIds.size,
      salesCents: group.salesCents,
    }));

  return {
    generatedAt: new Date().toISOString(),
    orders: {
      total: orderRows.length,
      active,
      cancelled,
      byStatus,
      byPaymentStatus,
      byPaymentMethod,
      activeValueCents,
      paidValueCents,
      averageActiveOrderCents:
        active > 0 ? Math.round(activeValueCents / active) : 0,
      last30DaysCount,
      last30DaysValueCents,
    },
    items: {
      byKind,
      topProducts,
    },
  };
}
