import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getPaginationItems } from "@/lib/pagination";
import { cn } from "@/lib/utils";

type PaginationProps = {
  page: number;
  totalPages: number;
  buildHref: (page: number) => string;
  ariaLabel?: string;
  className?: string;
};

const base =
  "inline-flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 rounded-full border px-3 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";
const idle =
  "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground";
const active = "border-foreground bg-foreground text-background";
const disabled = "border-border bg-background text-muted-foreground/50";

/**
 * Link-based pagination that works without JavaScript and preserves filters
 * through the `buildHref` callback.
 */
export function Pagination({
  page,
  totalPages,
  buildHref,
  ariaLabel = "ترقيم الصفحات",
  className,
}: PaginationProps) {
  if (totalPages <= 1) return null;
  const items = getPaginationItems(page, totalPages);

  return (
    <nav
      aria-label={ariaLabel}
      className={cn("flex flex-wrap items-center justify-center gap-2", className)}
    >
      {page > 1 ? (
        <Link
          href={buildHref(page - 1)}
          scroll={false}
          aria-label="الصفحة السابقة"
          className={cn(base, idle)}
        >
          <ChevronRight className="size-4" aria-hidden="true" />
          السابق
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(base, disabled)}>
          <ChevronRight className="size-4" aria-hidden="true" />
          السابق
        </span>
      )}

      <ol className="flex flex-wrap items-center justify-center gap-1.5">
        {items.map((item, index) =>
          item === "ellipsis" ? (
            <li key={`ellipsis-${index}`} aria-hidden="true">
              <span className="px-1 text-sm font-bold text-muted-foreground">
                …
              </span>
            </li>
          ) : (
            <li key={item}>
              <Link
                href={buildHref(item)}
                scroll={false}
                aria-label={`الصفحة ${item}`}
                aria-current={item === page ? "page" : undefined}
                className={cn(base, "px-0", item === page ? active : idle)}
              >
                {item}
              </Link>
            </li>
          ),
        )}
      </ol>

      {page < totalPages ? (
        <Link
          href={buildHref(page + 1)}
          scroll={false}
          aria-label="الصفحة التالية"
          className={cn(base, idle)}
        >
          التالي
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-disabled="true" className={cn(base, disabled)}>
          التالي
          <ChevronLeft className="size-4" aria-hidden="true" />
        </span>
      )}
    </nav>
  );
}
