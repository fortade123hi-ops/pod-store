"use server";

import type { ReviewActionResult } from "@/lib/reviews/types";
import {
  extractReviewFieldErrors,
  reviewFormSchema,
} from "@/lib/reviews/validation";
import {
  RATE_LIMIT_MESSAGES,
  checkReviewRateLimit,
} from "@/lib/security/rate-limit";
import { createPublicClient } from "@/lib/supabase/public";
import { notifyNewReview } from "@/lib/telegram/notifications";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Validate and store a public review submission.
 *
 * Uses the anonymous (cookie-less) Supabase client: the `reviews` RLS insert
 * policy allows `anon` inserts only as `pending`, never verified, and with a
 * null `user_id`. Pending reviews are invisible to the public until an admin
 * approves them from the dashboard.
 */
export async function submitReviewAction(
  _prevState: ReviewActionResult | null,
  formData: FormData,
): Promise<ReviewActionResult> {
  const parsed = reviewFormSchema.safeParse({
    product_id: readString(formData, "product_id"),
    author_name: readString(formData, "author_name"),
    rating: readString(formData, "rating"),
    title: readString(formData, "title"),
    body: readString(formData, "body"),
  });

  if (!parsed.success) {
    const fieldErrors = extractReviewFieldErrors(parsed.error);
    const hasFieldErrors = Object.keys(fieldErrors).length > 0;
    return {
      status: "error",
      message: hasFieldErrors
        ? "يرجى تصحيح الحقول المحددة أدناه."
        : "تعذّر إرسال التقييم. يرجى تحديث الصفحة والمحاولة مرة أخرى.",
      fieldErrors: hasFieldErrors ? fieldErrors : undefined,
    };
  }

  const limit = await checkReviewRateLimit();
  if (!limit.allowed) {
    return { status: "error", message: RATE_LIMIT_MESSAGES.review };
  }

  const supabase = createPublicClient();
  if (!supabase) {
    return {
      status: "error",
      message:
        "تعذّر إرسال تقييمك الآن لأن الخدمة غير مهيأة بعد. يرجى المحاولة لاحقاً.",
    };
  }

  try {
    const { error } = await supabase.from("reviews").insert({
      product_id: parsed.data.product_id,
      author_name: parsed.data.author_name,
      rating: parsed.data.rating,
      title: parsed.data.title,
      body: parsed.data.body,
      status: "pending",
      is_verified_purchase: false,
      user_id: null,
    });

    if (error) {
      console.error(
        "[reviews] failed to store review:",
        error.code ?? "unknown",
        error.message,
      );
      return {
        status: "error",
        message:
          "تعذّر إرسال تقييمك حالياً. يرجى المحاولة مرة أخرى لاحقاً.",
      };
    }
  } catch (error) {
    console.error(
      "[reviews] unexpected error while storing review:",
      error instanceof Error ? error.message : error,
    );
    return {
      status: "error",
      message: "تعذّر إرسال تقييمك حالياً. يرجى المحاولة مرة أخرى لاحقاً.",
    };
  }

  // Best-effort instant Telegram alert after the response is sent; never
  // throws or blocks the response.
  const reviewAlert = {
    authorName: parsed.data.author_name,
    rating: parsed.data.rating,
    title: parsed.data.title,
    body: parsed.data.body,
    productId: parsed.data.product_id,
  };
  runAfterResponse(() => notifyNewReview(reviewAlert));

  return {
    status: "success",
    message:
      "تم استلام تقييمك بنجاح! سيظهر في المتجر بعد مراجعته من فريق ستايلك.",
  };
}
