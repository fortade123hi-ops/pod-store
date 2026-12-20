import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  Check,
  ExternalLink,
  Quote,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { AdminEmptyState } from "@/components/admin/AdminEmptyState";
import { AdminPagination } from "@/components/admin/AdminPagination";
import { AdminPageSkeleton } from "@/components/admin/AdminSkeletons";
import { InlineActionForm } from "@/components/admin/InlineActionForm";
import { requireAdminPage } from "@/lib/admin/auth";
import {
  approveReviewAction,
  deleteReviewAction,
  rejectReviewAction,
} from "@/lib/admin/review-actions";
import {
  listAdminReviews,
  type AdminReview,
} from "@/lib/admin/review-queries";
import { adminCardClass } from "@/lib/admin/styles";
import { formatDateTime } from "@/lib/format";
import { parsePageParam } from "@/lib/pagination";
import {
  REVIEW_STATUSES,
  REVIEW_STATUS_LABELS,
  type ReviewStatus,
} from "@/lib/reviews/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "الآراء والتقييمات",
  description: "مراجعة تقييمات العملاء ونشرها أو رفضها أو حذفها.",
};

const STATUS_VALUES = new Set<string>(REVIEW_STATUSES);

const STATUS_STYLES: Record<ReviewStatus, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-800",
  rejected: "border-red-200 bg-red-50 text-red-700",
};

function readParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) return value[0] ?? "";
  return value ?? "";
}

function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-bold leading-none",
        STATUS_STYLES[status],
      )}
    >
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {REVIEW_STATUS_LABELS[status]}
    </span>
  );
}

function ReviewStars({ rating }: { rating: number }) {
  return (
    <span
      role="img"
      aria-label={`تقييم ${rating} من 5 نجوم`}
      className="inline-flex items-center gap-0.5"
    >
      {Array.from({ length: 5 }).map((_, index) => (
        <Star
          key={index}
          className={cn(
            "size-4",
            index < rating
              ? "fill-warning text-warning"
              : "text-border",
          )}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

function ReviewCard({ review }: { review: AdminReview }) {
  return (
    <li className="rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <ReviewStars rating={review.rating} />
            <ReviewStatusBadge status={review.status} />
          </div>
          <p className="text-sm font-bold text-foreground">
            {review.author_name}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatDateTime(review.created_at)}
            {review.is_verified_purchase ? " · شراء موثّق" : ""}
          </p>
        </div>
        <div className="text-end text-xs">
          {review.product_id ? (
            review.product_slug ? (
              <Link
                href={`/product/${review.product_slug}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand hover:underline"
              >
                {review.product_title ?? "منتج"}
                <ExternalLink className="size-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <span className="font-semibold text-muted-foreground">
                {review.product_title ?? "منتج محذوف"}
              </span>
            )
          ) : (
            <span className="font-semibold text-muted-foreground">
              تقييم عام عن المتجر
            </span>
          )}
        </div>
      </div>

      {review.title ? (
        <h3 className="mt-3 font-bold leading-7 text-foreground">
          {review.title}
        </h3>
      ) : null}
      <blockquote className="mt-2 whitespace-pre-line rounded-xl bg-muted/50 p-3.5 text-sm leading-7 text-foreground/90">
        <Quote
          className="mb-1 size-4 text-brand/50 rtl:-scale-x-100"
          aria-hidden="true"
        />
        {review.body}
      </blockquote>

      <div className="mt-4 flex flex-wrap items-start gap-2">
        {review.status !== "approved" ? (
          <InlineActionForm
            action={approveReviewAction}
            fields={{ review_id: review.id }}
            label="نشر التقييم"
            pendingLabel="جارٍ النشر…"
            variant="primary"
            icon={<Check className="size-4" aria-hidden="true" />}
          />
        ) : null}
        {review.status !== "rejected" ? (
          <InlineActionForm
            action={rejectReviewAction}
            fields={{ review_id: review.id }}
            label="رفض"
            pendingLabel="جارٍ الرفض…"
            variant="outline"
            confirmMessage="هل تريد رفض هذا التقييم وإخفاءه من المتجر؟"
            icon={<X className="size-4" aria-hidden="true" />}
          />
        ) : null}
        <InlineActionForm
          action={deleteReviewAction}
          fields={{ review_id: review.id }}
          label="حذف نهائي"
          pendingLabel="جارٍ الحذف…"
          variant="ghost"
          confirmMessage="هل تريد حذف هذا التقييم نهائياً؟ لا يمكن التراجع عن هذا الإجراء."
          icon={<Trash2 className="size-4 text-danger" aria-hidden="true" />}
        />
      </div>
    </li>
  );
}

async function ReviewsContent({
  searchParams,
}: Pick<PageProps<"/admin/reviews">, "searchParams">) {
  await requireAdminPage();

  const params = await searchParams;
  const rawStatus = readParam(params.status);
  const status: ReviewStatus | null = STATUS_VALUES.has(rawStatus)
    ? (rawStatus as ReviewStatus)
    : null;
  const requestedPage = parsePageParam(params.page);

  const {
    reviews,
    counts,
    totalReviews,
    page: currentPage,
    pageSize,
    total,
    totalPages,
  } = await listAdminReviews({ status, page: requestedPage, pageSize: 20 });

  const tabs: Array<{
    value: ReviewStatus | null;
    label: string;
    count: number;
  }> = [
    { value: null, label: "كل التقييمات", count: totalReviews },
    ...REVIEW_STATUSES.map((value) => ({
      value,
      label: REVIEW_STATUS_LABELS[value],
      count: counts[value],
    })),
  ];

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-2 text-sm font-bold text-brand">
            <Star className="size-4" aria-hidden="true" />
            إدارة التقييمات
          </p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            آراء العملاء
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-muted-foreground">
            راجع التقييمات الجديدة الواردة من المتجر وصفحات المنتجات، وانشر
            التقييمات المناسبة أو ارفضها أو احذفها نهائياً.
          </p>
        </div>
        <p className="rounded-full border border-border bg-card px-4 py-2 text-xs font-bold text-muted-foreground">
          إجمالي التقييمات:{" "}
          <span className="tabular-nums text-foreground">{totalReviews}</span>
        </p>
      </header>

      <section
        aria-label="تصفية التقييمات"
        className={cn(adminCardClass, "space-y-3")}
      >
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {tabs.map((tab) => {
            const active = tab.value === status;
            const href = tab.value
              ? `/admin/reviews?status=${tab.value}`
              : "/admin/reviews";
            return (
              <Link
                key={tab.value ?? "all"}
                href={href}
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
        {status === "pending" ? (
          <p className="text-xs leading-6 text-muted-foreground">
            التقييمات قيد المراجعة لا تظهر للزوار. اضغط «نشر التقييم» لإظهارها
            في الصفحة الرئيسية أو صفحة المنتج.
          </p>
        ) : null}
      </section>

      {reviews.length === 0 ? (
        <AdminEmptyState
          icon={Star}
          title={
            status
              ? `لا توجد تقييمات بحالة «${REVIEW_STATUS_LABELS[status]}»`
              : "لا توجد تقييمات بعد"
          }
          description={
            status
              ? "جرّب اختيار حالة أخرى أو اعرض كل التقييمات."
              : "عندما يرسل العملاء تقييماتهم من الصفحة الرئيسية أو صفحات المنتجات ستظهر هنا لمراجعتها قبل النشر."
          }
          action={
            status ? (
              <Link
                href="/admin/reviews"
                className="text-sm font-semibold text-brand hover:underline"
              >
                عرض كل التقييمات
              </Link>
            ) : null
          }
          className="bg-card"
        />
      ) : (
        <>
          <p className="text-xs font-semibold text-muted-foreground sm:text-sm">
            عدد التقييمات المطابقة:{" "}
            <span className="tabular-nums text-foreground">{total}</span>
          </p>
          <ul className="space-y-3">
            {reviews.map((review) => (
              <ReviewCard key={review.id} review={review} />
            ))}
          </ul>
          <AdminPagination
            page={currentPage}
            totalPages={totalPages}
            total={total}
            pageSize={pageSize}
            itemLabel="تقييم"
            buildHref={(page) => {
              const search = new URLSearchParams();
              if (status) search.set("status", status);
              if (page > 1) search.set("page", String(page));
              const query = search.toString();
              return query ? `/admin/reviews?${query}` : "/admin/reviews";
            }}
          />
        </>
      )}
    </div>
  );
}

export default function AdminReviewsPage({
  searchParams,
}: PageProps<"/admin/reviews">) {
  return (
    <Suspense
      fallback={<AdminPageSkeleton label="جارٍ تحميل التقييمات…" />}
    >
      <ReviewsContent searchParams={searchParams} />
    </Suspense>
  );
}
