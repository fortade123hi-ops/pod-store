"use server";

import { revalidatePath, updateTag } from "next/cache";
import { recordAdminAudit } from "@/lib/admin/audit";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type { AdminActionState } from "@/lib/admin/types";
import { REVIEWS_CACHE_TAG } from "@/lib/reviews/queries";
import type { ReviewStatus } from "@/lib/reviews/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

const INVALID_ID_MESSAGE =
  "معرّف التقييم غير صالح. يرجى تحديث الصفحة والمحاولة مرة أخرى.";
const GENERIC_ERROR = "تعذر تنفيذ الإجراء. يرجى المحاولة مرة أخرى.";
const NOT_FOUND_MESSAGE = "لم يتم العثور على التقييم المطلوب. ربما تم حذفه.";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function parseReviewId(formData: FormData): string | null {
  const value = readString(formData, "review_id").trim();
  if (value.length === 0 || value.length > 64) return null;
  return value;
}

type ExistingReview = {
  id: string;
  author_name: string;
  rating: number;
  title: string | null;
  body: string;
  status: ReviewStatus;
  product_id: string | null;
};

async function loadReviewSummary(review: ExistingReview): Promise<{
  details: Array<{ label: string; value: string }>;
  lines: string[];
}> {
  let productTitle: string | null = null;
  if (review.product_id) {
    try {
      const supabase = createAdminClient();
      const { data } = await supabase
        .from("products")
        .select("title")
        .eq("id", review.product_id)
        .maybeSingle();
      productTitle = data?.title ?? null;
    } catch {
      // Optional context only.
    }
  }
  return {
    details: [
      { label: "الكاتب", value: review.author_name },
      { label: "التقييم", value: `${review.rating} من 5` },
      {
        label: "المنتج",
        value: productTitle ?? "تقييم عام عن المتجر",
      },
    ],
    lines: [
      review.title ? `العنوان: ${review.title}` : null,
      `النص: ${review.body.slice(0, 300)}${review.body.length > 300 ? "…" : ""}`,
    ].filter((line): line is string => line !== null),
  };
}

function revalidateReviewViews(): void {
  // `updateTag` expires the tag immediately (no stale-while-revalidate), so
  // newly approved/rejected reviews show up on the very next page view.
  updateTag(REVIEWS_CACHE_TAG);
  revalidatePath("/");
  revalidatePath("/admin");
  revalidatePath("/admin/reviews");
  revalidatePath("/(storefront)/product/[slug]", "page");
}

async function moderateReview(
  formData: FormData,
  nextStatus: Extract<ReviewStatus, "approved" | "rejected">,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const reviewId = parseReviewId(formData);
  if (!reviewId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let existing: ExistingReview | null = null;
  try {
    const supabase = createAdminClient();
    const { data: current, error: readError } = await supabase
      .from("reviews")
      .select("id, author_name, rating, title, body, status, product_id")
      .eq("id", reviewId)
      .maybeSingle();
    if (readError) {
      console.error("[admin/reviews] read failed:", readError.message);
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!current) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }
    existing = current;

    const { data, error } = await supabase
      .from("reviews")
      .update({ status: nextStatus })
      .eq("id", reviewId)
      .select("id");

    if (error) {
      console.error("[admin/reviews] update failed:", error.message);
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data || data.length === 0) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }
  } catch (error) {
    console.error("[admin/reviews] update threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  const approved = nextStatus === "approved";
  recordAdminAudit(admin, {
    action: approved ? "review.approve" : "review.reject",
    entityType: "review",
    entityId: reviewId,
    summary: `${approved ? "نشر" : "رفض"} تقييم ${existing?.author_name ?? ""}${
      existing ? ` (${existing.rating} من 5)` : ""
    }`,
  });

  if (existing) {
    const review = existing;
    runAfterResponse(async () => {
      const summary = await loadReviewSummary(review);
      await notifyStoreChange({
        icon: approved ? "⭐" : "🚫",
        title: approved ? "تم نشر تقييم عميل" : "تم رفض تقييم عميل",
        source: "admin",
        details: summary.details,
        lines: summary.lines,
      });
    });
  }

  revalidateReviewViews();
  return {
    status: "success",
    message: approved
      ? "تم نشر التقييم وأصبح ظاهراً في المتجر."
      : "تم رفض التقييم ولن يظهر في المتجر.",
  };
}

/** Approve a pending/rejected review so it appears publicly. */
export async function approveReviewAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return moderateReview(formData, "approved");
}

/** Reject a review so it is hidden from the public storefront. */
export async function rejectReviewAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  return moderateReview(formData, "rejected");
}

/** Permanently delete a review. */
export async function deleteReviewAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const reviewId = parseReviewId(formData);
  if (!reviewId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let existing: ExistingReview | null = null;
  try {
    const supabase = createAdminClient();
    const { data: current, error: readError } = await supabase
      .from("reviews")
      .select("id, author_name, rating, title, body, status, product_id")
      .eq("id", reviewId)
      .maybeSingle();
    if (readError) {
      console.error("[admin/reviews] read failed:", readError.message);
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!current) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }
    existing = current;

    const { data, error } = await supabase
      .from("reviews")
      .delete()
      .eq("id", reviewId)
      .select("id");

    if (error) {
      console.error("[admin/reviews] delete failed:", error.message);
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data || data.length === 0) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }
  } catch (error) {
    console.error("[admin/reviews] delete threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "review.delete",
    entityType: "review",
    entityId: reviewId,
    summary: `حذف تقييم ${existing?.author_name ?? ""}${
      existing ? ` (${existing.rating} من 5)` : ""
    }`,
  });

  if (existing) {
    const review = existing;
    runAfterResponse(async () => {
      const summary = await loadReviewSummary(review);
      await notifyStoreChange({
        icon: "🗑️",
        title: "تم حذف تقييم عميل",
        source: "admin",
        details: summary.details,
        lines: summary.lines,
      });
    });
  }

  revalidateReviewViews();
  return { status: "success", message: "تم حذف التقييم نهائياً." };
}
