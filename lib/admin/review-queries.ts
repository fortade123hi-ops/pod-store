import "server-only";

import type { ReviewStatus } from "@/lib/reviews/types";
import { paginationMeta } from "@/lib/pagination";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";

const REVIEW_COLUMNS =
  "id, product_id, user_id, author_name, rating, title, body, status, is_verified_purchase, created_at, updated_at";

/**
 * Privileged review reads for the admin dashboard.
 *
 * Uses the service-role client (bypasses RLS). Pages and Server Actions MUST
 * verify the caller with `requireAdminPage()` / `getAdminUser()` before
 * calling into this module.
 */

export type AdminReview = Tables<"reviews"> & {
  product_title: string | null;
  product_slug: string | null;
};

export type AdminReviewListResult = {
  reviews: AdminReview[];
  counts: Record<ReviewStatus, number>;
  totalReviews: number;
  page: number;
  pageSize: number;
  /** Number of reviews matching the current status filter. */
  total: number;
  totalPages: number;
};

function fail(context: string, message: string): never {
  console.error(`[admin/review-queries] ${context}: ${message}`);
  throw new Error("تعذر تحميل البيانات المطلوبة من قاعدة البيانات.");
}

export async function listAdminReviews(
  options: {
    status?: ReviewStatus | null;
    limit?: number;
    page?: number;
    pageSize?: number;
  } = {},
): Promise<AdminReviewListResult> {
  const supabase = createAdminClient();
  const pageSize = Math.min(
    Math.max(options.pageSize ?? options.limit ?? 20, 1),
    100,
  );
  const requestedPage = Math.max(1, options.page ?? 1);

  const buildQuery = (page: number) => {
    let query = supabase
      .from("reviews")
      .select(REVIEW_COLUMNS, { count: "exact" })
      .order("created_at", { ascending: false });
    if (options.status) query = query.eq("status", options.status);
    const from = (page - 1) * pageSize;
    return query.range(from, from + pageSize - 1);
  };

  const [firstRes, allReviewsRes] = await Promise.all([
    buildQuery(requestedPage),
    supabase.from("reviews").select("id, status"),
  ]);

  if (firstRes.error) fail("list reviews", firstRes.error.message);
  if (allReviewsRes.error) fail("review counts", allReviewsRes.error.message);

  const counts: Record<ReviewStatus, number> = {
    pending: 0,
    approved: 0,
    rejected: 0,
  };
  let totalReviews = 0;
  for (const row of allReviewsRes.data ?? []) {
    totalReviews += 1;
    if (row.status in counts) counts[row.status] += 1;
  }

  const total = firstRes.count ?? 0;
  const meta = paginationMeta(requestedPage, pageSize, total);
  let rows = firstRes.data ?? [];
  if (meta.page !== requestedPage && total > 0) {
    const retry = await buildQuery(meta.page);
    if (retry.error) fail("list reviews", retry.error.message);
    rows = retry.data ?? [];
  }
  const productIds = [
    ...new Set(
      rows
        .map((row) => row.product_id)
        .filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
  const products = new Map<string, { title: string; slug: string }>();
  if (productIds.length > 0) {
    const { data, error } = await supabase
      .from("products")
      .select("id, title, slug")
      .in("id", productIds);
    if (error) {
      console.error("[admin/review-queries] product titles:", error.message);
    } else {
      for (const product of data ?? []) {
        products.set(product.id, {
          title: product.title,
          slug: product.slug,
        });
      }
    }
  }

  return {
    reviews: rows.map((row) => {
      const product = row.product_id ? products.get(row.product_id) : undefined;
      return {
        ...row,
        product_title: product?.title ?? null,
        product_slug: product?.slug ?? null,
      };
    }),
    counts,
    totalReviews,
    page: meta.page,
    pageSize: meta.pageSize,
    total,
    totalPages: meta.totalPages,
  };
}
