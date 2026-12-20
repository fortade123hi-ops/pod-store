import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import type { LoadResult } from "@/lib/catalog/types";
import type { Review } from "@/lib/reviews/types";
import { createPublicClient } from "@/lib/supabase/public";

/** Cache tag for every public review read; expire with `updateTag("reviews")`. */
export const REVIEWS_CACHE_TAG = "reviews";

const REVIEW_SELECT =
  "id, product_id, author_name, rating, title, body, is_verified_purchase, created_at";

type ReviewRow = {
  id: string;
  product_id: string | null;
  author_name: string;
  rating: number;
  title: string | null;
  body: string;
  is_verified_purchase: boolean;
  created_at: string;
};

function mapReview(row: ReviewRow): Review {
  return {
    id: row.id,
    productId: row.product_id,
    authorName: row.author_name,
    rating: row.rating,
    title: row.title,
    body: row.body,
    isVerifiedPurchase: row.is_verified_purchase,
    createdAt: row.created_at,
  };
}

/**
 * Approved general store reviews (no specific product) for the homepage.
 * Uses the cookie-less anon client + RLS, so only approved rows are visible.
 */
export async function getApprovedSiteReviews(
  limit = 12,
): Promise<LoadResult<Review[]>> {
  "use cache";
  cacheTag(REVIEWS_CACHE_TAG);
  cacheLife("minutes");

  const supabase = createPublicClient();
  if (!supabase) return { ok: false, reason: "unconfigured" };

  try {
    const { data, error } = await supabase
      .from("reviews")
      .select(REVIEW_SELECT)
      .eq("status", "approved")
      .is("product_id", null)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.error("[reviews] failed to load site reviews:", error.message);
      return { ok: false, reason: "error" };
    }

    return { ok: true, data: (data ?? []).map(mapReview) };
  } catch (error) {
    console.error("[reviews] unexpected error loading site reviews:", error);
    return { ok: false, reason: "error" };
  }
}

/** Approved reviews for one product, newest first. */
export async function getApprovedProductReviews(
  productId: string,
  limit = 12,
): Promise<LoadResult<Review[]>> {
  "use cache";
  cacheTag(REVIEWS_CACHE_TAG);
  cacheLife("minutes");

  const supabase = createPublicClient();
  if (!supabase) return { ok: false, reason: "unconfigured" };

  try {
    const { data, error } = await supabase
      .from("reviews")
      .select(REVIEW_SELECT)
      .eq("status", "approved")
      .eq("product_id", productId)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      console.error("[reviews] failed to load product reviews:", error.message);
      return { ok: false, reason: "error" };
    }

    return { ok: true, data: (data ?? []).map(mapReview) };
  } catch (error) {
    console.error(
      "[reviews] unexpected error loading product reviews:",
      error,
    );
    return { ok: false, reason: "error" };
  }
}
