import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Activity,
  ClipboardCheck,
  Eye,
  Globe,
  Monitor,
  MousePointerClick,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Tablet,
  Users,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  ANALYTICS_RANGES,
  getAdminAnalyticsSummary,
  type AnalyticsRangeDays,
} from "@/lib/admin/analytics-queries";
import { adminCardClass } from "@/lib/admin/styles";
import type { AnalyticsFunnelEventName } from "@/lib/analytics/shared";
import { formatDateTime, formatUSD } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "التحليلات",
  description:
    "مسار الشراء المجهول الهوية: مشاهدة المنتج، الإضافة إلى السلة، بدء الدفع، وإنشاء الطلب.",
};

const numberFormatter = new Intl.NumberFormat("en-US");

function formatNumber(value: number): string {
  return numberFormatter.format(value);
}

const FUNNEL_META: Record<
  AnalyticsFunnelEventName,
  { label: string; hint: string; icon: typeof Activity }
> = {
  product_view: {
    label: "مشاهدة المنتج",
    hint: "جلسات فتحت صفحة منتج",
    icon: Eye,
  },
  add_to_cart: {
    label: "الإضافة إلى السلة",
    hint: "جلسات أضافت قطعة جاهزة أو تصميماً مخصصاً",
    icon: ShoppingCart,
  },
  begin_checkout: {
    label: "بدء الدفع",
    hint: "جلسات فتحت نموذج إتمام الطلب",
    icon: MousePointerClick,
  },
  order_placed: {
    label: "إنشاء الطلب",
    hint: "طلبات أُنشئت فعلياً على الخادم",
    icon: ClipboardCheck,
  },
};

const DEVICE_META: Record<string, { label: string; icon: typeof Smartphone }> = {
  mobile: { label: "جوال", icon: Smartphone },
  tablet: { label: "جهاز لوحي", icon: Tablet },
  desktop: { label: "حاسوب", icon: Monitor },
  unknown: { label: "غير معروف", icon: Globe },
};

type AnalyticsPageProps = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function rangeLabel(range: AnalyticsRangeDays): string {
  return range === 7 ? "آخر 7 أيام" : "آخر 30 يوماً";
}

async function AnalyticsContent({ searchParams }: AnalyticsPageProps) {
  // Guard this page's own data reads; do not rely on the layout alone.
  await requireAdminPage();

  const params = await searchParams;
  const rawRange = Array.isArray(params.range) ? params.range[0] : params.range;
  const rangeDays: AnalyticsRangeDays = rawRange === "7" ? 7 : 30;
  const summary = await getAdminAnalyticsSummary(rangeDays);

  const { totals, funnel, topProducts, sources, devices, daily } = summary;
  const hasData = totals.events > 0;
  const activeRangeLabel = rangeLabel(rangeDays);

  const cards = [
    {
      label: "الجلسات",
      value: formatNumber(totals.sessions),
      hint: `${formatNumber(totals.visitors)} زائر مجهول الهوية`,
      icon: Users,
      dir: "rtl" as const,
    },
    {
      label: "مشاهدات الصفحات",
      value: formatNumber(totals.pageViews),
      hint: `${formatNumber(totals.events)} حدث مسجّل خلال ${activeRangeLabel}`,
      icon: Eye,
      dir: "rtl" as const,
    },
    {
      label: "مشاهدات المنتجات",
      value: formatNumber(totals.productViews),
      hint: "فتحات صفحات المنتجات في المتجر",
      icon: ShoppingBag,
      dir: "rtl" as const,
    },
    {
      label: "طلبات متتبَّعة",
      value: formatNumber(totals.trackedOrders),
      hint: `بقيمة ${formatUSD(totals.trackedOrderValueCents)}`,
      icon: ClipboardCheck,
      dir: "ltr" as const,
    },
  ];

  const reversedDaily = [...daily].reverse();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <Activity className="size-4" aria-hidden="true" />
            تحليلات المتجر
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            التحليلات ومسار الشراء
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            إحصاءات مجهولة الهوية وبلا ملفات تعريف ارتباط (Cookies): كيف يتنقّل
            الزوار من صفحة المنتج إلى السلة إلى إتمام الطلب خلال{" "}
            {activeRangeLabel}، دون تخزين أي بيانات شخصية.
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            آخر تحديث: {formatDateTime(summary.generatedAt)}
          </p>
        </div>

        <div
          role="group"
          aria-label="الفترة الزمنية"
          className="flex items-center gap-2"
        >
          {ANALYTICS_RANGES.map((range) => {
            const active = range === rangeDays;
            return (
              <Link
                key={range}
                href={`/admin/analytics?range=${range}`}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "rounded-full px-4 py-2 text-xs font-bold transition-colors",
                  active
                    ? "bg-foreground text-background"
                    : "border border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {rangeLabel(range)}
              </Link>
            );
          })}
        </div>
      </header>

      {summary.truncated ? (
        <p className="rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3 text-xs leading-6 text-foreground">
          عدد الأحداث في هذه الفترة كبير جداً، لذا عُرضت أحدث 100,000 حدث فقط.
          جرّب فترة أقصر للحصول على أرقام كاملة.
        </p>
      ) : null}

      {!hasData ? (
        <AdminEmptyState
          icon={Activity}
          title="لا توجد أحداث تحليلات بعد"
          description="بمجرد أن يبدأ الزوار بتصفّح المنتجات وإضافة القطع إلى السلة، ستظهر هنا أعداد الجلسات ومسار الشراء ومصادر الزيارات. لا تُسجَّل أي بيانات شخصية."
          className="bg-card"
        />
      ) : (
        <>
          <section
            aria-label="ملخص التحليلات"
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
                  <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                    {card.hint}
                  </p>
                </article>
              );
            })}
          </section>

          <section
            aria-labelledby="funnel-title"
            className={adminCardClass}
          >
            <div className="flex flex-wrap items-end justify-between gap-2">
              <div>
                <h2
                  id="funnel-title"
                  className="text-lg font-extrabold tracking-tight text-foreground"
                >
                  مسار الشراء
                </h2>
                <p className="mt-1 max-w-2xl text-xs leading-6 text-muted-foreground">
                  عدد الجلسات الفريدة التي وصلت إلى كل خطوة خلال{" "}
                  {activeRangeLabel}، ونسبة الانتقال من الخطوة السابقة.
                </p>
              </div>
              <span className="rounded-full bg-muted px-3 py-1 text-xs font-bold text-muted-foreground">
                {formatNumber(totals.sessions)} جلسة
              </span>
            </div>

            <ol className="mt-5 space-y-5">
              {funnel.map((step, index) => {
                const meta = FUNNEL_META[step.event];
                const StepIcon = meta.icon;
                const width = Math.max(
                  step.fromFirstPercent,
                  step.sessions > 0 ? 2 : 0,
                );
                return (
                  <li key={step.event}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand">
                          <StepIcon className="size-4" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-foreground">
                            {index + 1}. {meta.label}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {meta.hint}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-extrabold text-foreground tabular-nums">
                          {formatNumber(step.sessions)} جلسة
                        </span>
                        <span className="text-muted-foreground tabular-nums">
                          {formatNumber(step.events)} حدث
                        </span>
                        {step.fromPreviousPercent !== null ? (
                          <span
                            className={cn(
                              "rounded-full px-2.5 py-1 font-bold tabular-nums",
                              step.fromPreviousPercent > 0
                                ? "bg-brand-soft text-brand"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {step.fromPreviousPercent}% من السابق
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div
                      className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted"
                      aria-hidden="true"
                    >
                      <div
                        className="h-full rounded-full bg-brand"
                        style={{ width: `${width}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ol>

            <p className="mt-4 text-xs leading-6 text-muted-foreground">
              يُسجَّل حدث «إنشاء الطلب» من الخادم بعد نجاح عملية الطلب فقط، لذا
              لا يمكن للزوار تضخيمه. قد تظهر طلبات التصاميم المخصصة في السلة
              والدفع دون مشاهدة منتج سابق.
            </p>
          </section>

          <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
            <section
              aria-labelledby="top-products-title"
              className={adminCardClass}
            >
              <h2
                id="top-products-title"
                className="text-lg font-extrabold tracking-tight text-foreground"
              >
                المنتجات الأكثر مشاهدة وإضافة للسلة
              </h2>
              <p className="mt-1 text-xs leading-6 text-muted-foreground">
                مرتّبة حسب عدد جلسات المشاهدة خلال {activeRangeLabel}.
              </p>

              {topProducts.length === 0 ? (
                <p className="mt-5 rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                  لا توجد مشاهدات منتجات أو إضافات للسلة في هذه الفترة بعد.
                </p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full min-w-[560px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-border bg-muted/40 text-xs text-muted-foreground">
                        <th className="px-4 py-3 text-start font-bold">
                          المنتج
                        </th>
                        <th className="px-4 py-3 text-center font-bold">
                          مشاهدات
                        </th>
                        <th className="px-4 py-3 text-center font-bold">
                          جلسات المشاهدة
                        </th>
                        <th className="px-4 py-3 text-center font-bold">
                          إضافات للسلة
                        </th>
                        <th className="px-4 py-3 text-center font-bold">
                          معدل الإضافة
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {topProducts.map((product) => (
                        <tr
                          key={product.slug}
                          className="border-b border-border/70 last:border-b-0"
                        >
                          <td className="px-4 py-3.5">
                            {product.slug === "unknown" ? (
                              <span className="font-semibold text-muted-foreground">
                                غير مرتبط بمنتج
                              </span>
                            ) : (
                              <>
                                <a
                                  href={`/product/${product.slug}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="font-bold text-foreground underline decoration-border underline-offset-4 transition-colors hover:text-brand"
                                >
                                  {product.title ?? product.slug}
                                </a>
                                <p
                                  dir="ltr"
                                  className="mt-0.5 text-start font-mono text-[11px] text-muted-foreground"
                                >
                                  {product.slug}
                                </p>
                              </>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-center tabular-nums">
                            {formatNumber(product.views)}
                          </td>
                          <td className="px-4 py-3.5 text-center tabular-nums">
                            {formatNumber(product.viewSessions)}
                          </td>
                          <td className="px-4 py-3.5 text-center tabular-nums">
                            {formatNumber(product.adds)}
                          </td>
                          <td className="px-4 py-3.5 text-center">
                            {product.addRatePercent === null ? (
                              <span className="text-muted-foreground">—</span>
                            ) : (
                              <span
                                className={cn(
                                  "inline-flex rounded-full px-2.5 py-1 text-xs font-bold tabular-nums",
                                  product.addRatePercent > 0
                                    ? "bg-brand-soft text-brand"
                                    : "bg-muted text-muted-foreground",
                                )}
                              >
                                {product.addRatePercent}%
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <div className="space-y-4">
              <section
                aria-labelledby="sources-title"
                className={adminCardClass}
              >
                <h2
                  id="sources-title"
                  className="text-lg font-extrabold tracking-tight text-foreground"
                >
                  مصادر الزيارات
                </h2>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  أول مصدر إحالة أو وسم UTM لكل جلسة تصفّح.
                </p>
                {sources.length === 0 ? (
                  <p className="mt-5 rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                    لا توجد بيانات مصادر في هذه الفترة.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-2.5">
                    {sources.map((source) => (
                      <li
                        key={`${source.source}::${source.medium ?? ""}`}
                        className="flex items-center justify-between gap-3 rounded-2xl bg-muted/40 px-4 py-3"
                      >
                        <div className="min-w-0">
                          <p
                            dir="auto"
                            className="truncate text-sm font-bold text-foreground"
                          >
                            {source.source}
                          </p>
                          {source.medium ? (
                            <p
                              dir="auto"
                              className="mt-0.5 truncate text-xs text-muted-foreground"
                            >
                              {source.medium}
                            </p>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-end">
                          <p className="text-sm font-extrabold tabular-nums text-foreground">
                            {formatNumber(source.sessions)} جلسة
                          </p>
                          <p className="text-xs text-muted-foreground tabular-nums">
                            {formatNumber(source.pageViews)} مشاهدة صفحة
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              <section
                aria-labelledby="devices-title"
                className={adminCardClass}
              >
                <h2
                  id="devices-title"
                  className="text-lg font-extrabold tracking-tight text-foreground"
                >
                  الأجهزة
                </h2>
                <p className="mt-1 text-xs leading-6 text-muted-foreground">
                  تصنيف تقريبي من ترويسة المتصفح دون تخزين نوع الجهاز الفعلي.
                </p>
                {devices.length === 0 ? (
                  <p className="mt-5 rounded-2xl border border-dashed border-border bg-muted/30 px-4 py-6 text-center text-sm text-muted-foreground">
                    لا توجد بيانات أجهزة في هذه الفترة.
                  </p>
                ) : (
                  <ul className="mt-4 space-y-4">
                    {devices.map((device) => {
                      const meta =
                        DEVICE_META[device.device] ?? DEVICE_META.unknown;
                      const DeviceIcon = meta.icon;
                      return (
                        <li key={device.device}>
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="inline-flex items-center gap-2 font-bold text-foreground">
                              <DeviceIcon
                                className="size-4 text-muted-foreground"
                                aria-hidden="true"
                              />
                              {meta.label}
                            </span>
                            <span className="text-xs font-semibold text-muted-foreground tabular-nums">
                              {formatNumber(device.sessions)} جلسة ·{" "}
                              {device.sharePercent}% من الأحداث
                            </span>
                          </div>
                          <div
                            className="mt-2 h-2 overflow-hidden rounded-full bg-muted"
                            aria-hidden="true"
                          >
                            <div
                              className="h-full rounded-full bg-foreground"
                              style={{ width: `${device.sharePercent}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>
          </div>

          <section aria-labelledby="daily-title" className={adminCardClass}>
            <h2
              id="daily-title"
              className="text-lg font-extrabold tracking-tight text-foreground"
            >
              النشاط اليومي
            </h2>
            <p className="mt-1 text-xs leading-6 text-muted-foreground">
              أحداث كل يوم بتوقيت دمشق خلال {activeRangeLabel} (الأحدث أولاً).
            </p>
            <div className="mt-4 max-h-96 overflow-auto rounded-2xl border border-border">
              <table className="w-full min-w-[620px] border-collapse text-sm">
                <thead className="sticky top-0 z-10 bg-muted/90 backdrop-blur">
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th className="px-4 py-3 text-start font-bold">اليوم</th>
                    <th className="px-4 py-3 text-center font-bold">
                      مشاهدات الصفحات
                    </th>
                    <th className="px-4 py-3 text-center font-bold">
                      مشاهدة المنتج
                    </th>
                    <th className="px-4 py-3 text-center font-bold">
                      إضافة للسلة
                    </th>
                    <th className="px-4 py-3 text-center font-bold">
                      بدء الدفع
                    </th>
                    <th className="px-4 py-3 text-center font-bold">
                      الطلبات
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {reversedDaily.map((day) => (
                    <tr
                      key={day.date}
                      className="border-b border-border/70 last:border-b-0"
                    >
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold text-foreground">
                        <span dir="ltr" className="tabular-nums">
                          {day.date}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">
                        {formatNumber(day.pageViews)}
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">
                        {formatNumber(day.productViews)}
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">
                        {formatNumber(day.adds)}
                      </td>
                      <td className="px-4 py-2.5 text-center tabular-nums">
                        {formatNumber(day.checkouts)}
                      </td>
                      <td className="px-4 py-2.5 text-center font-bold tabular-nums">
                        {formatNumber(day.orders)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default function AdminAnalyticsPage({
  searchParams,
}: AnalyticsPageProps) {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل التحليلات…" />}
    >
      <AnalyticsContent searchParams={searchParams} />
    </Suspense>
  );
}
