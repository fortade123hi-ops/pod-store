import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  BarChart3,
  CircleDollarSign,
  ClipboardList,
  Package,
  Palette,
  Shirt,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import { getAdminSettings } from "@/lib/admin/queries";
import {
  getAdminReportSummary,
  type AdminReportProductRow,
} from "@/lib/admin/report-queries";
import { adminCardClass } from "@/lib/admin/styles";
import { formatDateTime, formatSYP, formatUSD } from "@/lib/format";
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUSES,
} from "@/lib/orders/labels";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "التقارير",
  description: "ملخص مبيعات المتجر وتوزيع الطلبات حسب الحالة والدفع والأكثر مبيعاً.",
};

const numberFormatter = new Intl.NumberFormat("en-US");

const ITEM_KIND_LABELS: Record<AdminReportProductRow["kind"], string> = {
  ready_made: "قطعة جاهزة",
  custom: "تصميم مخصص",
};

function percent(part: number, total: number): number {
  if (total <= 0 || part <= 0) return 0;
  return Math.min(100, Math.round((part / total) * 100));
}

async function ReportsContent() {
  // Guard this page's own data reads; do not rely on the layout alone.
  await requireAdminPage();

  const [report, settings] = await Promise.all([
    getAdminReportSummary(),
    getAdminSettings(),
  ]);

  const sypRate =
    settings && settings.syp_exchange_rate > 0
      ? settings.syp_exchange_rate
      : null;

  const { orders, items } = report;
  const totalOrders = orders.total;
  const hasOrders = totalOrders > 0;
  const topProducts = items.topProducts;

  const cards = [
    {
      label: "إجمالي الطلبات",
      value: numberFormatter.format(totalOrders),
      hint: `نشطة: ${numberFormatter.format(orders.active)} · ملغاة: ${numberFormatter.format(orders.cancelled)}`,
      icon: ClipboardList,
      dir: "rtl" as const,
    },
    {
      label: "قيمة الطلبات النشطة",
      value: formatUSD(orders.activeValueCents),
      hint: `متوسط قيمة الطلب: ${formatUSD(orders.averageActiveOrderCents)}`,
      icon: CircleDollarSign,
      dir: "ltr" as const,
    },
    {
      label: "الطلبات المدفوعة",
      value: formatUSD(orders.paidValueCents),
      hint: "قيمة الطلبات غير الملغاة التي حالتها مدفوع",
      icon: Wallet,
      dir: "ltr" as const,
    },
    {
      label: "آخر 30 يوماً",
      value: `${numberFormatter.format(orders.last30DaysCount)} طلب`,
      hint: `بقيمة ${formatUSD(orders.last30DaysValueCents)}`,
      icon: TrendingUp,
      dir: "rtl" as const,
    },
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <BarChart3 className="size-4" aria-hidden="true" />
            تقارير المتجر
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            التقارير
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            ملخص قراءة فقط لمبيعات المتجر: قيمة الطلبات وتوزيعها حسب الحالة
            والدفع، ومبيعات القطع الجاهزة والتصاميم المخصصة والأكثر مبيعاً.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            آخر تحديث: {formatDateTime(report.generatedAt)}
          </p>
        </div>
        <Link
          href="/admin/orders"
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <ClipboardList className="size-4" aria-hidden="true" />
          إدارة الطلبات
        </Link>
      </header>

      <section
        aria-label="ملخص المبيعات"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.label} className={adminCardClass}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-sm font-bold text-muted-foreground">
                  {card.label}
                </h2>
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-muted text-foreground">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
              </div>
              <p
                dir={card.dir}
                className="mt-3 text-2xl font-extrabold tracking-tight text-foreground tabular-nums sm:text-3xl"
              >
                {card.value}
              </p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {card.hint}
              </p>
              {card.label === "قيمة الطلبات النشطة" && sypRate != null ? (
                <p className="mt-1 text-xs font-semibold text-muted-foreground">
                  ما يعادل تقريباً {formatSYP(orders.activeValueCents, sypRate)}
                </p>
              ) : null}
            </article>
          );
        })}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <section
          aria-labelledby="reports-status-title"
          className={adminCardClass}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="reports-status-title"
                className="text-base font-extrabold text-foreground"
              >
                توزيع الطلبات حسب الحالة
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                جميع الطلبات المسجّلة في المتجر
              </p>
            </div>
            <span className="rounded-full border border-border bg-muted/50 px-3 py-1 text-xs font-bold text-muted-foreground">
              الإجمالي:{" "}
              <span className="tabular-nums text-foreground">
                {numberFormatter.format(totalOrders)}
              </span>
            </span>
          </div>

          {!hasOrders ? (
            <AdminEmptyState
              icon={BarChart3}
              title="لا توجد بيانات للتقارير بعد"
              description="ستظهر ملخصات المبيعات هنا تلقائياً بعد وصول أول طلب إلى المتجر."
              className="mt-4"
            />
          ) : (
            <ul className="mt-4 space-y-4">
              {ORDER_STATUSES.map((status) => {
                const count = orders.byStatus[status];
                const share = percent(count, totalOrders);
                return (
                  <li key={status}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <OrderStatusBadge status={status} />
                      <p className="text-xs font-bold text-muted-foreground">
                        <span className="tabular-nums text-foreground">
                          {numberFormatter.format(count)}
                        </span>{" "}
                        طلب · <span className="tabular-nums">{share}%</span>
                      </p>
                    </div>
                    <div
                      aria-hidden="true"
                      className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className={cn(
                          "h-full rounded-full",
                          status === "cancelled" ? "bg-danger/70" : "bg-brand",
                        )}
                        style={{ width: `${share}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section
            aria-labelledby="reports-payment-status-title"
            className={adminCardClass}
          >
            <h2
              id="reports-payment-status-title"
              className="text-base font-extrabold text-foreground"
            >
              حالات الدفع
            </h2>
            <ul className="mt-4 space-y-3">
              {PAYMENT_STATUSES.map((status) => {
                const count = orders.byPaymentStatus[status];
                const share = percent(count, totalOrders);
                return (
                  <li
                    key={status}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-muted/20 px-3.5 py-2.5"
                  >
                    <PaymentStatusBadge status={status} />
                    <p className="text-xs font-bold text-muted-foreground">
                      <span className="tabular-nums text-foreground">
                        {numberFormatter.format(count)}
                      </span>{" "}
                      طلب · <span className="tabular-nums">{share}%</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>

          <section
            aria-labelledby="reports-payment-method-title"
            className={adminCardClass}
          >
            <h2
              id="reports-payment-method-title"
              className="text-base font-extrabold text-foreground"
            >
              طرق الدفع
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              عدد الطلبات غير الملغاة وقيمتها الإجمالية لكل طريقة دفع.
            </p>
            <ul className="mt-4 space-y-3">
              {PAYMENT_METHODS.map((method) => {
                const bucket = orders.byPaymentMethod[method];
                const share = percent(bucket.count, orders.active);
                return (
                  <li
                    key={method}
                    className="rounded-xl border border-border/70 bg-muted/20 px-3.5 py-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-foreground">
                        {PAYMENT_METHOD_LABELS[method]}
                      </p>
                      <p
                        dir="ltr"
                        className="text-sm font-extrabold text-foreground tabular-nums"
                      >
                        {formatUSD(bucket.totalCents)}
                      </p>
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      <span className="tabular-nums text-foreground">
                        {numberFormatter.format(bucket.count)}
                      </span>{" "}
                      طلب نشط · <span className="tabular-nums">{share}%</span>
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </div>

      <section
        aria-labelledby="reports-kinds-title"
        className={adminCardClass}
      >
        <h2
          id="reports-kinds-title"
          className="text-base font-extrabold text-foreground"
        >
          مبيعات القطع الجاهزة والتصاميم المخصصة
        </h2>
        <p className="mt-1 text-xs leading-6 text-muted-foreground">
          تُستثنى أصناف الطلبات الملغاة من أرقام المبيعات أدناه.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {(["ready_made", "custom"] as const).map((kind) => {
            const summary = items.byKind[kind];
            const Icon = kind === "ready_made" ? Shirt : Palette;
            return (
              <article
                key={kind}
                className="flex items-center justify-between gap-4 rounded-2xl border border-border/70 bg-muted/20 p-4"
              >
                <div>
                  <p className="text-sm font-bold text-foreground">
                    {kind === "ready_made"
                      ? "القطع الجاهزة"
                      : "التصاميم المخصصة"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    <span className="tabular-nums text-foreground">
                      {numberFormatter.format(summary.units)}
                    </span>{" "}
                    قطعة مبيعة
                  </p>
                  <p
                    dir="ltr"
                    className="mt-1 text-start text-lg font-extrabold text-foreground tabular-nums"
                  >
                    {formatUSD(summary.salesCents)}
                  </p>
                  {sypRate != null ? (
                    <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                      {formatSYP(summary.salesCents, sypRate)}
                    </p>
                  ) : null}
                </div>
                <span
                  aria-hidden="true"
                  className="grid size-11 shrink-0 place-items-center rounded-xl bg-background text-foreground shadow-sm"
                >
                  <Icon className="size-5" />
                </span>
              </article>
            );
          })}
        </div>
      </section>

      <section
        aria-labelledby="reports-top-products-title"
        className={adminCardClass}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="reports-top-products-title"
              className="text-base font-extrabold text-foreground"
            >
              الأكثر مبيعاً
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              أعلى {topProducts.length || 0} منتجاً/تصميماً من حيث قيمة المبيعات
              (دون الطلبات الملغاة).
            </p>
          </div>
          <Package className="size-5 text-muted-foreground" aria-hidden="true" />
        </div>

        {topProducts.length === 0 ? (
          <AdminEmptyState
            icon={Package}
            title="لا توجد مبيعات مسجّلة بعد"
            description="عند وصول طلبات تحتوي قطعاً جاهزة أو تصاميم مخصصة ستظهر تفاصيل الأكثر مبيعاً هنا."
            className="mt-4"
          />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-4 py-3 text-start font-bold">المنتج / التصميم</th>
                  <th className="px-4 py-3 text-start font-bold">النوع</th>
                  <th className="px-4 py-3 text-center font-bold">الكميات</th>
                  <th className="px-4 py-3 text-center font-bold">عدد الطلبات</th>
                  <th className="px-4 py-3 text-start font-bold">قيمة المبيعات</th>
                </tr>
              </thead>
              <tbody>
                {topProducts.map((product, index) => (
                  <tr
                    key={`${product.kind}::${product.productTitle}`}
                    className="border-b border-border/70 last:border-b-0"
                  >
                    <td className="px-4 py-3.5 align-top">
                      <div className="flex items-start gap-2.5">
                        <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-extrabold text-muted-foreground tabular-nums">
                          {index + 1}
                        </span>
                        <span className="font-bold text-foreground">
                          {product.productTitle}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold leading-none",
                          product.kind === "custom"
                            ? "border-violet-200 bg-violet-50 text-violet-800"
                            : "border-sky-200 bg-sky-50 text-sky-800",
                        )}
                      >
                        {ITEM_KIND_LABELS[product.kind]}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center align-top font-bold tabular-nums text-foreground">
                      {numberFormatter.format(product.units)}
                    </td>
                    <td className="px-4 py-3.5 text-center align-top tabular-nums text-muted-foreground">
                      {numberFormatter.format(product.orders)}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p
                        dir="ltr"
                        className="text-start font-extrabold tabular-nums text-foreground"
                      >
                        {formatUSD(product.salesCents)}
                      </p>
                      {sypRate != null ? (
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {formatSYP(product.salesCents, sypRate)}
                        </p>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="rounded-2xl border border-border/70 bg-muted/30 px-4 py-3 text-xs leading-6 text-muted-foreground">
        ملاحظة: قيمة الطلبات النشطة تشمل جميع الطلبات غير الملغاة، بينما تستثني
        مبيعات المنتجات والقطع أصناف الطلبات الملغاة. صفحة التقارير للقراءة فقط
        ولا تُجري أي تعديل على الطلبات أو المنتجات.
      </p>
    </div>
  );
}

export default function AdminReportsPage() {
  return (
    <Suspense fallback={<AdminPageSkeleton label="جارٍ تحميل التقارير…" />}>
      <ReportsContent />
    </Suspense>
  );
}
