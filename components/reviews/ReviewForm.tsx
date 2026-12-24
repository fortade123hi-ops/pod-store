"use client";

import {
  useActionState,
  useId,
  useState,
  type ChangeEvent,
} from "react";
import {
  CircleCheck,
  Loader2,
  Send,
  Star,
  TriangleAlert,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { submitReviewAction } from "@/lib/reviews/actions";
import type {
  ReviewActionResult,
  ReviewField,
  ReviewFieldErrors,
} from "@/lib/reviews/types";
import { cn } from "@/lib/utils";

type FormValues = {
  authorName: string;
  title: string;
  body: string;
};

const EMPTY_VALUES: FormValues = {
  authorName: "",
  title: "",
  body: "",
};

const RATING_LABELS: Record<number, string> = {
  1: "سيئ",
  2: "مقبول",
  3: "جيد",
  4: "جيد جداً",
  5: "ممتاز",
};

const inputClass =
  "h-12 w-full rounded-2xl border border-border bg-background px-4 text-base text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

const textareaClass =
  "min-h-32 w-full rounded-2xl border border-border bg-background px-4 py-3 text-base leading-7 text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger aria-invalid:focus-visible:outline-danger sm:text-sm";

const labelClass = "mb-1.5 block text-sm font-bold text-foreground";

function FieldError({
  id,
  message,
}: {
  id: string;
  message: string | undefined;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      className="mt-1.5 flex items-start gap-1.5 text-xs font-semibold leading-5 text-danger"
    >
      <TriangleAlert
        className="mt-0.5 size-3.5 shrink-0"
        aria-hidden="true"
      />
      {message}
    </p>
  );
}

type ReviewFormProps = {
  /** When set, the review is attached to this product; otherwise it is a general store review. */
  productId?: string | null;
  heading?: string;
  description?: string;
};

/**
 * Public review form. Posts to `submitReviewAction`, which validates and
 * stores the review as `pending` for admin moderation. Field errors are shown
 * inline and a success banner replaces the form state after sending.
 */
export function ReviewForm({
  productId = null,
  heading = "شارك تجربتك مع ستايلك",
  description = "رأيك يساعد زبائن آخرين على الاختيار. تُنشر التقييمات بعد مراجعتها من فريق ستايلك.",
}: ReviewFormProps) {
  const rawId = useId();
  const idPrefix = `review-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const fieldIds: Record<ReviewField, string> = {
    author_name: `${idPrefix}-name`,
    rating: `${idPrefix}-rating`,
    title: `${idPrefix}-title`,
    body: `${idPrefix}-body`,
  };

  const [values, setValues] = useState<FormValues>(EMPTY_VALUES);
  const [rating, setRating] = useState(0);
  const [edited, setEdited] = useState<
    Partial<Record<ReviewField, boolean>>
  >({});
  const [state, formAction, isPending] = useActionState<
    ReviewActionResult | null,
    FormData
  >(submitReviewAction, null);

  // Clear the form after a successful send (sync state during render when the
  // action result changes, same pattern as the contact/admin forms).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (state?.status === "success") {
      setValues(EMPTY_VALUES);
      setRating(0);
      setEdited({});
    }
  }

  const fieldErrors: ReviewFieldErrors | undefined =
    state?.status === "error" ? state.fieldErrors : undefined;
  const hasEdited = Object.keys(edited).length > 0;
  const showSuccess = !isPending && state?.status === "success" && !hasEdited;
  const showError = !isPending && state?.status === "error";

  function handleChange(
    field: "authorName" | "title" | "body",
    event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
  ) {
    const value = event.target.value;
    setValues((previous) => ({ ...previous, [field]: value }));
    const errorField: ReviewField =
      field === "authorName" ? "author_name" : field;
    setEdited((previous) => ({ ...previous, [errorField]: true }));
  }

  function handleRating(value: number) {
    setRating(value);
    setEdited((previous) => ({ ...previous, rating: true }));
  }

  function fieldError(field: ReviewField): string | undefined {
    if (edited[field]) return undefined;
    return fieldErrors?.[field];
  }

  function describedBy(field: ReviewField): string | undefined {
    return fieldError(field) ? `${fieldIds[field]}-error` : undefined;
  }

  return (
    <form
      action={formAction}
      noValidate
      aria-busy={isPending || undefined}
      onSubmit={() => setEdited({})}
      className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-7"
    >
      {productId ? (
        <input type="hidden" name="product_id" value={productId} />
      ) : null}

      <div className="mb-6">
        <h2 className="text-xl font-extrabold tracking-tight">{heading}</h2>
        <p className="mt-2 text-sm leading-7 text-muted-foreground">
          {description}
        </p>
      </div>

      <div aria-live="polite" className="empty:hidden">
        {showSuccess ? (
          <div
            role="status"
            className="mb-5 flex items-start gap-3 rounded-2xl border border-success/25 bg-emerald-50 p-4 text-sm font-semibold leading-7 text-emerald-800"
          >
            <CircleCheck
              className="mt-1 size-5 shrink-0"
              aria-hidden="true"
            />
            <span>{state.message}</span>
          </div>
        ) : null}
      </div>

      {showError ? (
        <div
          role="alert"
          className="mb-5 flex items-start gap-3 rounded-2xl border border-danger/25 bg-red-50 p-4 text-sm font-semibold leading-7 text-red-800"
        >
          <TriangleAlert className="mt-1 size-5 shrink-0" aria-hidden="true" />
          <span>{state.message}</span>
        </div>
      ) : null}

      <div className="space-y-5">
        <div>
          <span id={`${fieldIds.rating}-label`} className={labelClass}>
            تقييمك{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </span>
          <div
            role="group"
            aria-labelledby={`${fieldIds.rating}-label`}
            aria-describedby={describedBy("rating")}
            dir="ltr"
            className="mt-1.5 flex w-fit items-center gap-1"
          >
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => handleRating(value)}
                aria-label={`${value} من 5 نجوم`}
                aria-pressed={rating === value}
                className="rounded-xl p-2 text-warning transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <Star
                  className={cn(
                    "size-7",
                    rating >= value
                      ? "fill-warning text-warning"
                      : "text-border",
                  )}
                  aria-hidden="true"
                />
              </button>
            ))}
          </div>
          <input
            type="hidden"
            name="rating"
            value={rating > 0 ? String(rating) : ""}
          />
          <p className="mt-1 text-xs font-semibold text-muted-foreground">
            {rating > 0
              ? `${rating} من 5 — ${RATING_LABELS[rating]}`
              : "اختر تقييماً من 1 إلى 5 نجوم."}
          </p>
          <FieldError
            id={`${fieldIds.rating}-error`}
            message={fieldError("rating")}
          />
        </div>

        <div>
          <label htmlFor={fieldIds.author_name} className={labelClass}>
            الاسم{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <input
            id={fieldIds.author_name}
            name="author_name"
            type="text"
            autoComplete="name"
            placeholder="مثال: أحمد محمد"
            required
            aria-required="true"
            maxLength={80}
            value={values.authorName}
            onChange={(event) => handleChange("authorName", event)}
            aria-invalid={fieldError("author_name") ? true : undefined}
            aria-describedby={describedBy("author_name")}
            className={inputClass}
          />
          <FieldError
            id={`${fieldIds.author_name}-error`}
            message={fieldError("author_name")}
          />
        </div>

        <div>
          <label htmlFor={fieldIds.title} className={labelClass}>
            عنوان التقييم{" "}
            <span className="font-normal text-muted-foreground">
              (اختياري)
            </span>
          </label>
          <input
            id={fieldIds.title}
            name="title"
            type="text"
            placeholder="مثال: جودة ممتازة وطباعة واضحة"
            maxLength={120}
            value={values.title}
            onChange={(event) => handleChange("title", event)}
            aria-invalid={fieldError("title") ? true : undefined}
            aria-describedby={describedBy("title")}
            className={inputClass}
          />
          <FieldError
            id={`${fieldIds.title}-error`}
            message={fieldError("title")}
          />
        </div>

        <div>
          <label htmlFor={fieldIds.body} className={labelClass}>
            رأيك{" "}
            <span className="text-danger" aria-hidden="true">
              *
            </span>
          </label>
          <textarea
            id={fieldIds.body}
            name="body"
            rows={4}
            placeholder="حدّثنا عن تجربتك مع الخامة والطباعة والمقاس والتوصيل…"
            required
            aria-required="true"
            maxLength={2000}
            value={values.body}
            onChange={(event) => handleChange("body", event)}
            aria-invalid={fieldError("body") ? true : undefined}
            aria-describedby={describedBy("body")}
            className={textareaClass}
          />
          <div className="mt-1.5 flex items-start justify-between gap-3">
            <FieldError
              id={`${fieldIds.body}-error`}
              message={fieldError("body")}
            />
            <span className="ms-auto shrink-0 text-xs tabular-nums text-muted-foreground">
              {values.body.length} / 2000
            </span>
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={isPending}
        className={cn(
          buttonVariants({ size: "lg" }),
          "mt-6 w-full disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto",
        )}
      >
        {isPending ? (
          <>
            <Loader2 className="size-5 animate-spin" aria-hidden="true" />
            جارٍ الإرسال…
          </>
        ) : (
          <>
            <Send className="size-5" aria-hidden="true" />
            إرسال التقييم
          </>
        )}
      </button>
    </form>
  );
}
