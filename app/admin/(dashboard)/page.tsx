import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowLeft,
  BarChart3,
  CircleCheck,
  ClipboardList,
  LayoutDashboard,
  Package,
  Settings,
  Shirt,
  TriangleAlert,
} from "lucide-react";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { OrderStatusBadge } from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  LOW_STOCK_THRESHOLD,
  getAdminProductSummary,
  getAdminSettings,
  listAdminLowStockVariants,
  listAdminOrders,
} from "@/lib/admin/queries";
import { adminCardClass } from "@/lib/admin/styles";
import { formatDateTime, formatSYP, formatUSD } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "نظرة عامة",
  description: "ملخص الطلبات والمنتجات والمخزون في متجر ستايلك.",
};

const numberFormatter = new Intl.NumberFormat("en-US");

function StockBadge({ quantity }: { quantity: number }) {
  const out = quantity <= 0;
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold leading-none",
        out
          ? "border-red-200 bg-red-50 text-red-700"
          : "border-amber-200 bg-amber-50 text-amber-800",
      )}
    >
      {out ? "نفد المخزون" : `المتبقي: ${quantity}`}
    </span>
  );
}

async function OverviewContent() {
  // Guard this page's own data reads; do not rely on the layout alone.
  await requireAdminPage();

  const [ordersResult, productStats, lowStock, settings] = await Promise.all([
    listAdminOrders({ limit: 6 }),
    getAdminProductSummary(),
    listAdminLowStockVariants(6),
    getAdminSettings(),
  ]);

  const activeProducts = productStats.activeProducts;
  const totalProducts = productStats.totalProducts;
  const lowStockTotal = productStats.lowStockCount;
  const pendingCount = ordersResult.counts.pending;
  const latestOrders = ordersResult.orders;

  const stats = [
    {
      label: "بانتظار التأكيد",
      value: numberFormatter.format(pendingCount),
      hint: "طلبات جديدة تحتاج إلى مراجعة وتأكيد",
      href: "/admin/orders?status=pending",
      icon: ClipboardList,
      highlight: pendingCount > 0,
    },
    {
      label: "إجمالي الطلبات",
      value: numberFormatter.format(ordersResult.totalOrders),
      hint: `قيد التجهيز: ${ordersResult.counts.in_production} · قيد التوصيل: ${ordersResult.counts.shipped}`,
      href: "/admin/orders",
      icon: Package,
      highlight: false,
    },
    {
      label: "المنتجات النشطة",
      value: `${activeProducts} / ${totalProducts}`,
      hint: "منتج ظاهر في المتجر من أصل كل المنتجات",
      href: "/admin/products",
      icon: Shirt,
      highlight: false,
    },
    {
      label: "تنبيهات المخزون",
      value: numberFormatter.format(lowStockTotal),
      hint: `متغيرات نشطة كميتها ${LOW_STOCK_THRESHOLD} أو أقل`,
      href: "/admin/products",
      icon: TriangleAlert,
      highlight: lowStockTotal > 0,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <LayoutDashboard className="size-4" aria-hidden="true" />
            لوحة التحكم
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            نظرة عامة
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            متابعة سريعة لطلبات الدفع عند الاستلام وطلبات شام كاش، وحالة المنتجات
            والمخزون، وإعدادات المتجر.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/admin/orders"
            className={buttonVariants({ variant: "primary", size: "sm" })}
          >
            <ClipboardList className="size-4" aria-hidden="true" />
            إدارة الطلبات
          </Link>
          <Link
            href="/admin/reports"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            <BarChart3 className="size-4" aria-hidden="true" />
            التقارير
          </Link>
          <Link
            href="/admin/products/new"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            إضافة منتج
          </Link>
        </div>
      </header>

      <section aria-label="ملخص المتجر" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Link
              key={stat.label}
              href={stat.href}
              className={cn(
                adminCardClass,
                "group flex flex-col gap-3 transition-colors hover:border-brand/40",
                stat.highlight && "border-amber-300 bg-amber-50/60",
              )}
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-muted-foreground">
                  {stat.label}
                </span>
                <span
                  className={cn(
                    "grid size-10 shrink-0 place-items-center rounded-xl",
                    stat.highlight
                      ? "bg-amber-100 text-amber-800"
                      : "bg-muted text-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                </span>
              </div>
              <p className="text-3xl font-extrabold tracking-tight text-foreground">
                {stat.value}
              </p>
              <p className="text-xs leading-5 text-muted-foreground">
                {stat.hint}
              </p>
            </Link>
          );
        })}
      </section>

      <section
        aria-labelledby="quick-settings-title"
        className={cn(adminCardClass, "flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between")}
      >
        <div className="min-w-0">
          <h2
            id="quick-settings-title"
            className="flex items-center gap-2 text-base font-extrabold text-foreground"
          >
            <Settings className="size-5 text-muted-foreground" aria-hidden="true" />
            إعدادات المتجر الحالية
          </h2>
          {settings ? (
            <dl className="mt-4 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2 xl:grid-cols-4">
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  سعر الصرف
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  <span dir="ltr">1$</span> ={" "}
                  {numberFormatter.format(settings.syp_exchange_rate)} ل.س
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  قيمة التوصيل
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  {formatUSD(settings.shipping_fee)}
                  <span className="ms-2 text-xs font-medium text-muted-foreground">
                    ({formatSYP(settings.shipping_fee, settings.syp_exchange_rate)})
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  التوصيل المجاني
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  {settings.free_shipping_threshold != null
                    ? `للطلبات من ${formatUSD(settings.free_shipping_threshold)}`
                    : "غير مفعّل"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  الدفع عند الاستلام
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  {settings.cod_enabled ? "مفعّل" : "متوقف"}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold text-muted-foreground">
                  شام كاش
                </dt>
                <dd className="mt-0.5 font-bold text-foreground">
                  {settings.sham_cash_enabled
                    ? `مفعّل (عربون ${settings.sham_cash_deposit_percent}%)`
                    : "متوقف"}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="mt-2 text-sm leading-7 text-muted-foreground">
              لم يتم ضبط صف إعدادات المتجر بعد. افتح صفحة الإعدادات واحفظ القيم
              لتفعيل عرض الأسعار بالليرة والتوصيل.
            </p>
          )}
        </div>
        <Link
          href="/admin/settings"
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "shrink-0 self-start lg:self-center",
          })}
        >
          تعديل الإعدادات
          <ArrowLeft className="size-4" aria-hidden="true" />
        </Link>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <section aria-labelledby="latest-orders-title" className={adminCardClass}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="latest-orders-title"
                className="text-base font-extrabold text-foreground"
              >
                أحدث الطلبات
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                آخر {latestOrders.length} طلباً وردت إلى المتجر
              </p>
            </div>
            <Link
              href="/admin/orders"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              كل الطلبات
              <ArrowLeft className="size-4" aria-hidden="true" />
            </Link>
          </div>

          {latestOrders.length === 0 ? (
            <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-background text-muted-foreground shadow-sm">
                <ClipboardList className="size-6" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-foreground">
                لا توجد طلبات بعد
              </p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                ستظهر الطلبات الجديدة هنا فور إتمامها من المتجر.
              </p>
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse text-sm">
                <thead>
                  <tr className="border-b border-border text-start text-xs font-bold text-muted-foreground">
                    <th className="px-2 py-2.5 text-start font-bold">الطلب</th>
                    <th className="px-2 py-2.5 text-start font-bold">العميل</th>
                    <th className="px-2 py-2.5 text-start font-bold">الإجمالي</th>
                    <th className="px-2 py-2.5 text-start font-bold">الحالة</th>
                    <th className="px-2 py-2.5 text-end font-bold">
                      <span className="sr-only">إجراء</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {latestOrders.map((order) => (
                    <tr
                      key={order.id}
                      className="border-b border-border/70 last:border-b-0"
                    >
                      <td className="px-2 py-3 align-top">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          dir="ltr"
                          className="inline-block text-start text-sm font-extrabold text-brand hover:underline"
                        >
                          {order.order_number}
                        </Link>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {formatDateTime(order.created_at)}
                        </p>
                      </td>
                      <td className="px-2 py-3 align-top">
                        <p className="font-bold text-foreground">
                          {order.customer_name}
                        </p>
                        <p
                          dir="ltr"
                          className="mt-0.5 text-start text-xs text-muted-foreground"
                        >
                          {order.customer_phone}
                        </p>
                      </td>
                      <td className="px-2 py-3 align-top">
                        <p className="font-extrabold text-foreground">
                          {formatUSD(order.total)}
                        </p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {order.items_count}{" "}
                          {order.items_count === 1 ? "قطعة" : "قطع"}
                        </p>
                      </td>
                      <td className="px-2 py-3 align-top">
                        <OrderStatusBadge status={order.status} />
                      </td>
                      <td className="px-2 py-3 text-end align-top">
                        <Link
                          href={`/admin/orders/${order.id}`}
                          className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-brand hover:bg-brand-soft"
                        >
                          التفاصيل
                          <ArrowLeft className="size-3.5" aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="low-stock-title" className={adminCardClass}>
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="low-stock-title"
                className="text-base font-extrabold text-foreground"
              >
                مخزون منخفض
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                متغيرات نشطة كميتها {LOW_STOCK_THRESHOLD} أو أقل
              </p>
            </div>
            {lowStockTotal > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-800">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {lowStockTotal} تنبيه
              </span>
            ) : null}
          </div>

          {lowStock.length === 0 ? (
            <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-border bg-muted/30 px-6 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-success">
                <CircleCheck className="size-6" aria-hidden="true" />
              </span>
              <p className="mt-3 text-sm font-bold text-foreground">
                المخزون بحالة جيدة
              </p>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                لا توجد متغيرات نشطة تحتاج إلى إعادة تعبئة حالياً.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-border/70">
              {lowStock.map((variant) => (
                <li
                  key={variant.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="size-9 shrink-0 rounded-full border border-border shadow-inner"
                      style={{ backgroundColor: variant.color_hex }}
                    />
                    <div className="min-w-0">
                      <Link
                        href={`/admin/products/${variant.product_id}`}
                        className="block truncate text-sm font-bold text-foreground hover:text-brand"
                      >
                        {variant.product_title}
                      </Link>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                        <span>{variant.color_name}</span>
                        <span aria-hidden="true">·</span>
                        <span>مقاس {variant.size}</span>
                        {!variant.product_is_active ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-bold text-muted-foreground">
                              منتج مخفي
                            </span>
                          </>
                        ) : null}
                      </p>
                    </div>
                  </div>
                  <StockBadge quantity={variant.stock_quantity} />
                </li>
              ))}
            </ul>
          )}

          {lowStock.length > 0 ? (
            <div className="mt-5 border-t border-border pt-4">
              <Link
                href="/admin/products"
                className="inline-flex items-center gap-1.5 text-sm font-bold text-brand hover:underline"
              >
                إدارة المخزون
                <ArrowLeft className="size-4" aria-hidden="true" />
              </Link>
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default function AdminOverviewPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton />}>
      <OverviewContent />
    </Suspense>
  );
}
