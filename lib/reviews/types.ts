/** Shared review types (safe to import from client components). */

export type ReviewStatus = "pending" | "approved" | "rejected";

export const REVIEW_STATUSES: readonly ReviewStatus[] = [
  "pending",
  "approved",
  "rejected",
];

export const REVIEW_STATUS_LABELS: Record<ReviewStatus, string> = {
  pending: "قيد المراجعة",
  approved: "منشور",
  rejected: "مرفوض",
};

export type Review = {
  id: string;
  productId: string | null;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  isVerifiedPurchase: boolean;
  createdAt: string;
};

export type ReviewField = "author_name" | "rating" | "title" | "body";

export type ReviewFieldErrors = Partial<Record<ReviewField, string>>;

export const REVIEW_FIELDS: readonly ReviewField[] = [
  "author_name",
  "rating",
  "title",
  "body",
];

/** Result returned by `submitReviewAction`. */
export type ReviewActionResult =
  | {
      status: "success";
      message: string;
    }
  | {
      status: "error";
      message: string;
      fieldErrors?: ReviewFieldErrors;
    };
