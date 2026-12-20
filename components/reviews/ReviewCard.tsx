import { BadgeCheck, Quote, Star } from "lucide-react";
import { formatDate } from "@/lib/format";
import type { Review } from "@/lib/reviews/types";

type ReviewCardProps = {
  review: Review;
};

/** Public review card shared by the homepage and product pages. */
export function ReviewCard({ review }: ReviewCardProps) {
  const initial = review.authorName.trim().charAt(0) || "؟";

  return (
    <article className="flex h-full flex-col rounded-3xl border border-border bg-background p-6">
      <div className="flex items-start justify-between gap-3">
        <div
          role="img"
          aria-label={`تقييم ${review.rating} من 5 نجوم`}
          className="flex items-center gap-0.5"
        >
          {Array.from({ length: 5 }).map((_, index) => (
            <Star
              key={index}
              className={
                index < review.rating
                  ? "size-4 fill-warning text-warning"
                  : "size-4 text-border"
              }
              aria-hidden="true"
            />
          ))}
        </div>
        <Quote
          className="size-6 text-brand/40 rtl:-scale-x-100"
          aria-hidden="true"
        />
      </div>

      {review.title ? (
        <h3 className="mt-4 font-bold leading-7 text-foreground">
          {review.title}
        </h3>
      ) : null}

      <blockquote className="mt-3 flex-1 whitespace-pre-line text-sm leading-8 text-foreground/90">
        <p>«{review.body}»</p>
      </blockquote>

      <footer className="mt-5 flex items-center gap-3 border-t border-border pt-4">
        <span
          aria-hidden="true"
          className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-extrabold text-brand"
        >
          {initial}
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold">{review.authorName}</p>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
            <span>{formatDate(review.createdAt)}</span>
            {review.isVerifiedPurchase ? (
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                <BadgeCheck className="size-3.5" aria-hidden="true" />
                شراء موثّق
              </span>
            ) : null}
          </p>
        </div>
      </footer>
    </article>
  );
}
