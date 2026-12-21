import "server-only";

import {
  getAdminSettings,
  listAdminLowStockVariants,
  listAdminProducts,
} from "@/lib/admin/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type OrderStatus,
  type PaymentMethod,
} from "@/lib/orders/labels";
import { escapeTelegramHtml, type TelegramSendResult } from "./client";

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type ReportLanguage = "ar" | "en";

export type HealthOverall = "ok" | "degraded" | "down";

export type PageHealthCheck = {
  path: string;
  ok: boolean;
  status: number | null;
  duration_ms: number | null;
  error?: string;
};

export type LowStockItem = {
  product_title: string;
  color_name: string;
  size: string;
  stock_quantity: number;
};

export type RecentOrderItem = {
  order_number: string;
  status: OrderStatus;
  status_label_ar: string;
  total_usd: number;
  payment_method: PaymentMethod;
  payment_method_label_ar: string;
  customer_name: string;
  city: string;
  created_at: string;
};

export type LatestMessageItem = {
  name: string;
  subject: string | null;
  created_at: string;
};

export type StoreReportData = {
  generated_at: string;
  generated_at_damascus: string;
  site_url: string;
  store_name: string;
  health: {
    overall: HealthOverall;
    database_ok: boolean;
    database_error: string | null;
    pages: PageHealthCheck[];
  };
  products: {
    total: number;
    active: number;
    inactive: number;
    total_active_stock: number;
    low_stock_count: number;
    low_stock: LowStockItem[];
  } | null;
  orders: {
    total: number;
    counts_by_status: Record<OrderStatus, number>;
    open_orders: number;
    today_count: number;
    today_revenue_usd: number;
    total_revenue_usd: number;
    sham_cash_count: number;
    pending_deposits_count: number;
    recent: RecentOrderItem[];
  } | null;
  messages: {
    total: number;
    new_count: number;
    latest_new: LatestMessageItem[];
  } | null;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const DAMASCUS_TIME_ZONE = "Asia/Damascus";
const PAGE_CHECK_TIMEOUT_MS = 10_000;
const PAGE_PATHS = ["/", "/shop"] as const;

export function getSiteBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  const fallback = "https://stylek-store.onrender.com";
  return (configured || fallback).replace(/\/+$/, "");
}

function normalizeSiteUrl(siteUrl?: string): string {
  return (siteUrl?.trim() || getSiteBaseUrl()).replace(/\/+$/, "");
}

function damascusDateKey(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: DAMASCUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function formatDamascusDateTime(value: Date | string): string {
  const date = typeof value === "string" ? new Date(value) : value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: DAMASCUS_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(",", "");
}

function roundUsd(cents: number): number {
  return Math.round(cents) / 100;
}

function formatUsd(value: number): string {
  return `$${value.toFixed(2)}`;
}

function emptyStatusCounts(): Record<OrderStatus, number> {
  return Object.fromEntries(
    ORDER_STATUSES.map((status) => [status, 0]),
  ) as Record<OrderStatus, number>;
}

/* ------------------------------------------------------------------ */
/* Health checks                                                       */
/* ------------------------------------------------------------------ */

async function checkPage(
  siteUrl: string,
  path: string,
): Promise<PageHealthCheck> {
  const startedAt = Date.now();
  try {
    const response = await fetch(`${siteUrl}${path}`, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(PAGE_CHECK_TIMEOUT_MS),
    });
    const duration = Date.now() - startedAt;
    // Drain the body so the connection can be reused/closed cleanly.
    await response.arrayBuffer().catch(() => undefined);
    return {
      path,
      ok: response.status === 200,
      status: response.status,
      duration_ms: duration,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      path,
      ok: false,
      status: null,
      duration_ms: Date.now() - startedAt,
      error: message.slice(0, 200),
    };
  }
}

export async function checkStoreHealth(siteUrl?: string): Promise<{
  site_url: string;
  checked_at: string;
  overall: HealthOverall;
  database_ok: boolean;
  pages: PageHealthCheck[];
}> {
  const base = normalizeSiteUrl(siteUrl);
  const [pages, databaseOk] = await Promise.all([
    Promise.all(PAGE_PATHS.map((path) => checkPage(base, path))),
    (async () => {
      try {
        const result = await createAdminClient()
          .from("store_settings")
          .select("id")
          .eq("id", 1)
          .maybeSingle();
        return !result.error;
      } catch {
        return false;
      }
    })(),
  ]);

  const allPagesOk = pages.every((page) => page.ok);
  const overall: HealthOverall = !databaseOk
    ? "down"
    : allPagesOk
      ? "ok"
      : "degraded";

  return {
    site_url: base,
    checked_at: new Date().toISOString(),
    overall,
    database_ok: databaseOk,
    pages,
  };
}

/* ------------------------------------------------------------------ */
/* Report data                                                         */
/* ------------------------------------------------------------------ */

export async function loadStoreReportData(options?: {
  siteUrl?: string;
}): Promise<StoreReportData> {
  const base = normalizeSiteUrl(options?.siteUrl);
  const now = new Date();

  const [pages, database] = await Promise.all([
    Promise.all(PAGE_PATHS.map((path) => checkPage(base, path))),
    loadDatabaseReport(now).catch((error: unknown) => ({
      ok: false as const,
      error: error instanceof Error ? error.message : String(error),
    })),
  ]);

  const databaseOk = database.ok;
  const allPagesOk = pages.every((page) => page.ok);
  const overall: HealthOverall = !databaseOk
    ? "down"
    : allPagesOk
      ? "ok"
      : "degraded";

  const db = database.ok
    ? database.data
    : { products: null, orders: null, messages: null, store_name: null };

  return {
    generated_at: now.toISOString(),
    generated_at_damascus: formatDamascusDateTime(now),
    site_url: base,
    store_name: db.store_name ?? "ستايلك",
    health: {
      overall,
      database_ok: databaseOk,
      database_error: database.ok ? null : database.error,
      pages,
    },
    products: db.products,
    orders: db.orders,
    messages: db.messages,
  };
}

type DatabaseReport = {
  store_name: string | null;
  products: NonNullable<StoreReportData["products"]>;
  orders: NonNullable<StoreReportData["orders"]>;
  messages: NonNullable<StoreReportData["messages"]>;
};

async function loadDatabaseReport(now: Date): Promise<
  | { ok: true; data: DatabaseReport }
  | { ok: false; error: string }
> {
  const supabase = createAdminClient();
  const [products, lowStock, settings, ordersRes, messagesRes] =
    await Promise.all([
      listAdminProducts(),
      listAdminLowStockVariants(10),
      getAdminSettings(),
      supabase
        .from("orders")
        .select(
          "order_number, status, total, payment_method, deposit_verified_at, customer_name, city, created_at",
        )
        .order("created_at", { ascending: false }),
      supabase
        .from("contact_messages")
        .select("id, name, subject, status, created_at")
        .order("created_at", { ascending: false }),
    ]);

  if (ordersRes.error) {
    return { ok: false, error: `orders: ${ordersRes.error.message}` };
  }
  if (messagesRes.error) {
    return { ok: false, error: `contact messages: ${messagesRes.error.message}` };
  }

  const orderRows = ordersRes.data ?? [];
  const messageRows = messagesRes.data ?? [];
  const todayKey = damascusDateKey(now);

  const counts = emptyStatusCounts();
  let todayCount = 0;
  let todayRevenueCents = 0;
  let totalRevenueCents = 0;
  let shamCashCount = 0;
  let pendingDepositsCount = 0;

  for (const order of orderRows) {
    if (order.status in counts) counts[order.status] += 1;
    if (order.payment_method === "sham_cash") {
      shamCashCount += 1;
      if (!order.deposit_verified_at && order.status !== "cancelled") {
        pendingDepositsCount += 1;
      }
    }
    if (order.status === "cancelled") continue;
    totalRevenueCents += order.total;
    if (damascusDateKey(order.created_at) === todayKey) {
      todayCount += 1;
      todayRevenueCents += order.total;
    }
  }

  const openOrders =
    counts.pending + counts.confirmed + counts.in_production + counts.ready + counts.shipped;

  const activeProducts = products.filter((product) => product.is_active);
  const activeLowStock = lowStock.filter((variant) => variant.product_is_active);

  const newMessages = messageRows.filter((message) => message.status === "new");

  return {
    ok: true,
    data: {
      store_name: settings?.store_name ?? null,
      products: {
        total: products.length,
        active: activeProducts.length,
        inactive: products.length - activeProducts.length,
        total_active_stock: activeProducts.reduce(
          (sum, product) => sum + product.total_stock,
          0,
        ),
        low_stock_count: activeLowStock.length,
        low_stock: activeLowStock.slice(0, 10).map((variant) => ({
          product_title: variant.product_title,
          color_name: variant.color_name,
          size: variant.size,
          stock_quantity: variant.stock_quantity,
        })),
      },
      orders: {
        total: orderRows.length,
        counts_by_status: counts,
        open_orders: openOrders,
        today_count: todayCount,
        today_revenue_usd: roundUsd(todayRevenueCents),
        total_revenue_usd: roundUsd(totalRevenueCents),
        sham_cash_count: shamCashCount,
        pending_deposits_count: pendingDepositsCount,
        recent: orderRows.slice(0, 5).map((order) => ({
          order_number: order.order_number,
          status: order.status,
          status_label_ar: ORDER_STATUS_LABELS[order.status],
          total_usd: roundUsd(order.total),
          payment_method: order.payment_method,
          payment_method_label_ar:
            PAYMENT_METHOD_LABELS[order.payment_method] ?? order.payment_method,
          customer_name: order.customer_name,
          city: order.city,
          created_at: order.created_at,
        })),
      },
      messages: {
        total: messageRows.length,
        new_count: newMessages.length,
        latest_new: newMessages.slice(0, 3).map((message) => ({
          name: message.name,
          subject: message.subject,
          created_at: message.created_at,
        })),
      },
    },
  };
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

const STATUS_LABELS_EN: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  in_production: "In production",
  ready: "Ready",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function pageLine(page: PageHealthCheck, language: ReportLanguage): string {
  const name =
    page.path === "/"
      ? language === "ar"
        ? "الرئيسية"
        : "Home"
      : language === "ar"
        ? "المتجر"
        : "Shop";
  if (page.ok) {
    const ms = page.duration_ms !== null ? ` (${page.duration_ms}ms)` : "";
    return `✅ ${name}${ms}`;
  }
  const detail = page.status ? `HTTP ${page.status}` : (page.error ?? "failed");
  return `❌ ${name} — ${escapeTelegramHtml(detail)}`;
}

/** Render the report as Telegram HTML (max 4096 chars). */
export function formatStoreReport(
  data: StoreReportData,
  language: ReportLanguage = "ar",
): string {
  const ar = language === "ar";
  const lines: string[] = [];

  const healthIcon =
    data.health.overall === "ok"
      ? "🟢"
      : data.health.overall === "degraded"
        ? "🟡"
        : "🔴";
  const healthText =
    data.health.overall === "ok"
      ? ar
        ? "الموقع يعمل بشكل طبيعي"
        : "Site is up and healthy"
      : data.health.overall === "degraded"
        ? ar
          ? "الموقع يعمل مع ملاحظات"
          : "Site is up with issues"
        : ar
          ? "المتجر لا يعمل بشكل صحيح"
          : "Store is down";

  lines.push(
    ar
      ? `📊 <b>تقرير متجر ${escapeTelegramHtml(data.store_name)}</b>`
      : `📊 <b>${escapeTelegramHtml(data.store_name)} store report</b>`,
  );
  lines.push(
    `🗓 ${data.generated_at_damascus} (${ar ? "دمشق" : "Damascus"})`,
  );
  lines.push("");

  // Health
  lines.push(ar ? "<b>حالة الموقع</b>" : "<b>Site health</b>");
  lines.push(`${healthIcon} ${healthText}`);
  lines.push(
    `🌐 ${data.health.pages.map((page) => pageLine(page, language)).join(" · ")}`,
  );
  lines.push(
    data.health.database_ok
      ? ar
        ? "🗄 قاعدة البيانات: تعمل ✅"
        : "🗄 Database: connected ✅"
      : ar
        ? `🗄 قاعدة البيانات: خطأ ❌ ${escapeTelegramHtml(data.health.database_error ?? "")}`
        : `🗄 Database: error ❌ ${escapeTelegramHtml(data.health.database_error ?? "")}`,
  );
  lines.push("");

  // Orders
  lines.push(ar ? "<b>الطلبات</b>" : "<b>Orders</b>");
  if (!data.orders) {
    lines.push(ar ? "⚠️ تعذّر قراءة الطلبات." : "⚠️ Could not read orders.");
  } else {
    const o = data.orders;
    const c = o.counts_by_status;
    lines.push(
      ar
        ? `• الإجمالي: <b>${o.total}</b> · اليوم: <b>${o.today_count}</b> · قيد التنفيذ: ${o.open_orders}`
        : `• Total: <b>${o.total}</b> · Today: <b>${o.today_count}</b> · Open: ${o.open_orders}`,
    );
    lines.push(
      ar
        ? `• مبيعات اليوم: ${formatUsd(o.today_revenue_usd)} · إجمالي الطلبات (بدون الملغى): ${formatUsd(o.total_revenue_usd)}`
        : `• Today's value: ${formatUsd(o.today_revenue_usd)} · Total (excl. cancelled): ${formatUsd(o.total_revenue_usd)}`,
    );
    lines.push(
      ar
        ? `• بانتظار التأكيد: ${c.pending} · مؤكد: ${c.confirmed} · قيد التجهيز: ${c.in_production} · جاهز: ${c.ready}`
        : `• Pending: ${c.pending} · Confirmed: ${c.confirmed} · In production: ${c.in_production} · Ready: ${c.ready}`,
    );
    lines.push(
      ar
        ? `• قيد التوصيل: ${c.shipped} · تم التسليم: ${c.delivered} · ملغى: ${c.cancelled}`
        : `• Shipped: ${c.shipped} · Delivered: ${c.delivered} · Cancelled: ${c.cancelled}`,
    );
    lines.push(
      ar
        ? `• شام كاش: ${o.sham_cash_count} طلب · عربون بانتظار التحقق: <b>${o.pending_deposits_count}</b>`
        : `• Sham Cash: ${o.sham_cash_count} orders · Deposits awaiting verification: <b>${o.pending_deposits_count}</b>`,
    );
    if (o.recent.length > 0) {
      lines.push(ar ? "<b>أحدث الطلبات</b>" : "<b>Latest orders</b>");
      for (const order of o.recent) {
        const statusLabel = ar
          ? order.status_label_ar
          : STATUS_LABELS_EN[order.status];
        const methodLabel = ar
          ? order.payment_method_label_ar
          : order.payment_method === "sham_cash"
            ? "Sham Cash"
            : "COD";
        lines.push(
          `• <code>${escapeTelegramHtml(order.order_number)}</code> — ${escapeTelegramHtml(order.customer_name)} — ${formatUsd(order.total_usd)} — ${escapeTelegramHtml(statusLabel)} — ${escapeTelegramHtml(methodLabel)}`,
        );
      }
    }
  }
  lines.push("");

  // Products & stock
  lines.push(ar ? "<b>المنتجات والمخزون</b>" : "<b>Products &amp; stock</b>");
  if (!data.products) {
    lines.push(
      ar ? "⚠️ تعذّر قراءة المنتجات." : "⚠️ Could not read products.",
    );
  } else {
    const p = data.products;
    lines.push(
      ar
        ? `• المنتجات: ${p.active} نشط · ${p.inactive} غير نشط · إجمالي المخزون: ${p.total_active_stock}`
        : `• Products: ${p.active} active · ${p.inactive} inactive · total stock: ${p.total_active_stock}`,
    );
    if (p.low_stock_count === 0) {
      lines.push(
        ar
          ? "• المخزون المنخفض: لا يوجد ✅"
          : "• Low stock: none ✅",
      );
    } else {
      lines.push(
        ar
          ? `• تنبيه مخزون منخفض (${p.low_stock_count}):`
          : `• Low stock alerts (${p.low_stock_count}):`,
      );
      for (const item of p.low_stock.slice(0, 6)) {
        lines.push(
          `  – ${escapeTelegramHtml(item.product_title)} / ${escapeTelegramHtml(item.color_name)} / ${escapeTelegramHtml(item.size)}: ${item.stock_quantity}`,
        );
      }
    }
  }
  lines.push("");

  // Contact messages
  lines.push(ar ? "<b>رسائل التواصل</b>" : "<b>Contact messages</b>");
  if (!data.messages) {
    lines.push(ar ? "⚠️ تعذّر قراءة الرسائل." : "⚠️ Could not read messages.");
  } else {
    const m = data.messages;
    lines.push(
      ar
        ? `• الإجمالي: ${m.total} · جديدة: <b>${m.new_count}</b>`
        : `• Total: ${m.total} · New: <b>${m.new_count}</b>`,
    );
    for (const message of m.latest_new) {
      lines.push(
        `  – ${escapeTelegramHtml(message.name)}: ${escapeTelegramHtml(message.subject ?? "")}`,
      );
    }
  }

  return lines.join("\n");
}

/** Load the report, send it to the configured Telegram chat, and return both. */
export async function sendStoreReportToTelegram(options?: {
  language?: ReportLanguage;
  siteUrl?: string;
}): Promise<{
  report: StoreReportData;
  text: string;
  sent: TelegramSendResult;
}> {
  const language = options?.language ?? "ar";
  const report = await loadStoreReportData({ siteUrl: options?.siteUrl });
  const text = formatStoreReport(report, language);
  const { sendTelegramMessage } = await import("./client");
  const sent = await sendTelegramMessage({ text });
  return { report, text, sent };
}
