import "server-only";

import type { ReviewStatus } from "@/lib/reviews/types";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";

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
};

function fail(context: string, message: string): never {
  console.error(`[admin/review-queries] ${context}: ${message}`);
  throw new Error("تعذر تحميل البيانات المطلوبة من قاعدة البيانات.");
}

export async function listAdminReviews(
  options: { status?: ReviewStatus | null; limit?: number } = {},
): Promise<AdminReviewListResult> {
  const supabase = createAdminClient();

  let query = supabase
    .from("reviews")
    .select("*")
    .order("created_at", { ascending: false });
  if (options.status) query = query.eq("status", options.status);

  const [reviewsRes, allReviewsRes] = await Promise.all([
    query.limit(options.limit ?? 200),
    supabase.from("reviews").select("id, status"),
  ]);

  if (reviewsRes.error) fail("list reviews", reviewsRes.error.message);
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

  const rows = reviewsRes.data ?? [];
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
  };
}
