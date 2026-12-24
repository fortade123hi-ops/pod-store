import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  ArrowLeft,
  ClipboardList,
  RotateCcw,
  Search,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import {
  OrderStatusBadge,
  PaymentStatusBadge,
} from "@/components/admin/StatusBadge";
import { buttonVariants } from "@/components/ui/button";
import { requireAdminPage } from "@/lib/admin/auth";
import { getAdminSettings, listAdminOrders } from "@/lib/admin/queries";
import { adminCardClass, adminInputClass } from "@/lib/admin/styles";
import { formatDateTime, formatSYP, formatUSD } from "@/lib/format";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  type OrderStatus,
} from "@/lib/orders/labels";
import { parsePageParam } from "@/lib/pagination";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "الطلبات",
  description: "إدارة طلبات الدفع عند الاستلام وطلبات شام كاش وتحديث حالاتها.",
};

const STATUS_VALUES = new Set<string>(ORDER_STATUSES);

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function buildOrdersHref(options: {
  status?: OrderStatus | null;
  q?: string;
  page?: number;
}): string {
  const params = new URLSearchParams();
  if (options.status) params.set("status", options.status);
  if (options.q) params.set("q", options.q);
  if (options.page && options.page > 1) {
    params.set("page", String(options.page));
  }
  const query = params.toString();
  return query ? `/admin/orders?${query}` : "/admin/orders";
}

async function OrdersContent({
  searchParams,
}: Pick<PageProps<"/admin/orders">, "searchParams">) {
  await requireAdminPage();

  const params = await searchParams;
  const rawStatus = readParam(params.status);
  const status: OrderStatus | null = STATUS_VALUES.has(rawStatus)
    ? (rawStatus as OrderStatus)
    : null;
  const q = readParam(params.q).trim().slice(0, 100);
  const requestedPage = parsePageParam(params.page);

  const [result, settings] = await Promise.all([
    listAdminOrders({
      status,
      search: q || null,
      page: requestedPage,
      pageSize: 20,
    }),
    getAdminSettings(),
  ]);
  const sypRate =
    settings && settings.syp_exchange_rate > 0
      ? settings.syp_exchange_rate
      : null;
  const {
    orders,
    counts,
    totalOrders,
    page: currentPage,
    pageSize,
    total,
    totalPages,
  } = result;
  const hasFilters = status !== null || q !== "";

  const tabs: Array<{ value: OrderStatus | null; label: string; count: number }> = [
    { value: null, label: "كل الطلبات", count: totalOrders },
    ...ORDER_STATUSES.map((value) => ({
      value,
      label: ORDER_STATUS_LABELS[value],
      count: counts[value],
    })),
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <ClipboardList className="size-4" aria-hidden="true" />
            إدارة الطلبات
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            الطلبات
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            راجع طلبات الدفع عند الاستلام وطلبات شام كاش، وحدّث حالة كل طلب
            ورقم شحنته، وافحص التصاميم المخصصة وملفات الطباعة المرفقة.
          </p>
        </div>
        <p className="rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-muted-foreground">
          إجمالي الطلبات:{" "}
          <span className="tabular-nums text-foreground">{totalOrders}</span>
        </p>
      </header>

      <section aria-label="تصفية الطلبات" className={cn(adminCardClass, "space-y-4")}>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {tabs.map((tab) => {
            const active = tab.value === status;
            return (
              <Link
                key={tab.value ?? "all"}
                href={buildOrdersHref({ status: tab.value, q })}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-bold transition-colors",
                  active
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {tab.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
                    active
                      ? "bg-background/20 text-background"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  {tab.count}
                </span>
              </Link>
            );
          })}
        </div>

        <form
          method="get"
          action="/admin/orders"
          role="search"
          className="flex flex-col gap-2 sm:flex-row"
        >
          {status ? <input type="hidden" name="status" value={status} /> : null}
          <div className="relative min-w-0 flex-1">
            <label htmlFor="orders-search" className="sr-only">
              البحث في الطلبات
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <input
              key={q}
              id="orders-search"
              type="search"
              name="q"
              defaultValue={q}
              maxLength={100}
              placeholder="ابحث برقم الطلب، رقم الشحنة، اسم العميل، الهاتف، المدينة أو العنوان…"
              className={cn(adminInputClass, "ps-10")}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className={buttonVariants({ variant: "primary", size: "md" })}
            >
              <Search className="size-4" aria-hidden="true" />
              بحث
            </button>
            {hasFilters ? (
              <Link
                href="/admin/orders"
                className={buttonVariants({ variant: "outline", size: "md" })}
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                مسح
              </Link>
            ) : null}
          </div>
        </form>
      </section>

      {orders.length === 0 ? (
        <AdminEmptyState
          icon={ClipboardList}
          title={hasFilters ? "لا توجد طلبات مطابقة" : "لا توجد طلبات بعد"}
          description={
            hasFilters
              ? "جرّب تعديل كلمة البحث أو اختيار حالة أخرى، أو اعرض كل الطلبات."
              : "عندما يُتمّ العملاء طلباتهم من المتجر ستظهر هنا لمتابعتها وتحديث حالتها."
          }
          action={
            hasFilters ? (
              <Link
                href="/admin/orders"
                className={buttonVariants({ variant: "outline", size: "sm" })}
              >
                عرض كل الطلبات
              </Link>
            ) : null
          }
          className="bg-card"
        />
      ) : (
        <>
          <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
            عدد الطلبات المطابقة:{" "}
            <span className="tabular-nums text-foreground">{total}</span>
            {hasFilters ? " (بحسب التصفية الحالية)" : ""}
          </p>

          {/* Desktop table */}
          <div className={cn(adminCardClass, "hidden overflow-x-auto p-0 md:block")}>
            <table className="w-full min-w-[900px] border-collapse text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                  <th className="px-4 py-3 text-start font-bold">الطلب</th>
                  <th className="px-4 py-3 text-start font-bold">العميل</th>
                  <th className="px-4 py-3 text-start font-bold">المدينة</th>
                  <th className="px-4 py-3 text-center font-bold">القطع</th>
                  <th className="px-4 py-3 text-start font-bold">الإجمالي</th>
                  <th className="px-4 py-3 text-start font-bold">الحالة</th>
                  <th className="px-4 py-3 text-start font-bold">الدفع</th>
                  <th className="px-4 py-3 text-end font-bold">
                    <span className="sr-only">إجراء</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => (
                  <tr
                    key={order.id}
                    className="border-b border-border/70 transition-colors last:border-b-0 hover:bg-muted/30"
                  >
                    <td className="px-4 py-3.5 align-top">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        dir="ltr"
                        className="inline-block text-start font-extrabold text-brand hover:underline"
                      >
                        {order.order_number}
                      </Link>
                      <p className="mt-1 whitespace-nowrap text-xs text-muted-foreground">
                        {formatDateTime(order.created_at)}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 align-top">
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
                    <td className="px-4 py-3.5 align-top text-muted-foreground">
                      <span className="block">{order.city}</span>
                      {order.tracking_number ? (
                        <span className="mt-1 block text-[11px] text-muted-foreground">
                          شحنة:{" "}
                          <span
                            dir="ltr"
                            className="inline-block font-mono font-semibold text-foreground"
                          >
                            {order.tracking_number}
                          </span>
                        </span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-center align-top tabular-nums">
                      {order.items_count}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <p className="font-extrabold text-foreground">
                        {formatUSD(order.total)}
                      </p>
                      {sypRate != null ? (
                        <p className="mt-0.5 whitespace-nowrap text-xs text-muted-foreground">
                          {formatSYP(order.total, sypRate)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="px-4 py-3.5 align-top">
                      <PaymentStatusBadge status={order.payment_status} />
                      <p className="mt-1 text-[11px] font-semibold text-muted-foreground">
                        {PAYMENT_METHOD_LABELS[order.payment_method]}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-end align-top">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className={buttonVariants({ variant: "outline", size: "sm" })}
                        aria-label={`عرض تفاصيل الطلب ${order.order_number}`}
                      >
                        التفاصيل
                        <ArrowLeft className="size-4" aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile cards */}
          <ul className="space-y-3 md:hidden">
            {orders.map((order) => (
              <li
                key={order.id}
                className="rounded-2xl border border-border bg-card p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      href={`/admin/orders/${order.id}`}
                      dir="ltr"
                      className="inline-block text-start text-base font-extrabold text-brand hover:underline"
                    >
                      {order.order_number}
                    </Link>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {formatDateTime(order.created_at)}
                    </p>
                  </div>
                  <OrderStatusBadge status={order.status} />
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      العميل
                    </dt>
                    <dd className="mt-0.5 font-bold text-foreground">
                      {order.customer_name}
                    </dd>
                    <dd
                      dir="ltr"
                      className="text-start text-xs text-muted-foreground"
                    >
                      {order.customer_phone}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      الإجمالي
                    </dt>
                    <dd className="mt-0.5 font-extrabold text-foreground">
                      {formatUSD(order.total)}
                    </dd>
                    {sypRate != null ? (
                      <dd className="text-xs text-muted-foreground">
                        {formatSYP(order.total, sypRate)}
                      </dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      المدينة
                    </dt>
                    <dd className="mt-0.5 text-muted-foreground">
                      {order.city}
                    </dd>
                    {order.tracking_number ? (
                      <dd className="mt-1 text-xs text-muted-foreground">
                        شحنة:{" "}
                        <span
                          dir="ltr"
                          className="inline-block break-all font-mono font-semibold text-foreground"
                        >
                          {order.tracking_number}
                        </span>
                      </dd>
                    ) : null}
                  </div>
                  <div>
                    <dt className="text-xs font-semibold text-muted-foreground">
                      القطع والدفع
                    </dt>
                    <dd className="mt-0.5 flex flex-wrap items-center gap-2">
                      <span className="text-xs font-bold text-muted-foreground">
                        {order.items_count}{" "}
                        {order.items_count === 1 ? "قطعة" : "قطع"}
                      </span>
                      <PaymentStatusBadge status={order.payment_status} />
                    </dd>
                    <dd className="mt-1 text-[11px] font-semibold text-muted-foreground">
                      {PAYMENT_METHOD_LABELS[order.payment_method]}
                    </dd>
                  </div>
                </dl>

                <Link
                  href={`/admin/orders/${order.id}`}
                  className={buttonVariants({
                    variant: "outline",
                    size: "sm",
                    className: "mt-4 w-full",
                  })}
                >
                  عرض التفاصيل
                  <ArrowLeft className="size-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>

          <AdminPagination
            page={currentPage}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            itemLabel="طلب"
            buildHref={(page) =>
              buildOrdersHref({ status, q: q || undefined, page })
            }
          />
        </>
      )}
    </div>
  );
}

export default function AdminOrdersPage({
  searchParams,
}: PageProps<"/admin/orders">) {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل الطلبات…" />}
    >
      <OrdersContent searchParams={searchParams} />
    </Suspense>
  );
}
