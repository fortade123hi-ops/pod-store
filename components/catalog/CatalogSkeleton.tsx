import { cn } from "@/lib/utils";

type CatalogSkeletonProps = {
  /** Number of placeholder cards to show. */
  count?: number;
  className?: string;
};

function SkeletonCard() {
  return (
    <div className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="aspect-[4/5] animate-pulse bg-muted" />
      <div className="space-y-2 p-3 sm:p-4">
        <div className="h-3 w-2/5 animate-pulse rounded-full bg-muted" />
        <div className="h-4 w-4/5 animate-pulse rounded-full bg-muted" />
        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
          <div className="h-3.5 w-14 animate-pulse rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}

/** Loading placeholder matching the catalog layout (filters + product grid). */
export function CatalogSkeleton({ count = 8, className }: CatalogSkeletonProps) {
  return (
    <div role="status" aria-live="polite" className={cn("mt-8", className)}>
      <span className="sr-only">جارٍ تحميل المنتجات…</span>
      <div aria-hidden="true">
        <div className="rounded-3xl border border-border bg-card p-4 sm:p-5">
          <div className="h-3 w-24 animate-pulse rounded-full bg-muted" />
          <div className="mt-3 flex gap-2">
            <div className="h-9 w-20 animate-pulse rounded-full bg-muted" />
            <div className="h-9 w-28 animate-pulse rounded-full bg-muted" />
            <div className="h-9 w-24 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="mt-5 h-3 w-16 animate-pulse rounded-full bg-muted" />
          <div className="mt-3 flex gap-2">
            <div className="h-9 w-28 animate-pulse rounded-full bg-muted" />
            <div className="h-9 w-20 animate-pulse rounded-full bg-muted" />
            <div className="h-9 w-20 animate-pulse rounded-full bg-muted" />
          </div>
        </div>
        <ul className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: count }, (_, index) => (
            <li key={index} className="min-w-0">
              <SkeletonCard />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

type ProductGridSkeletonProps = {
  count?: number;
  className?: string;
};

/** Loading placeholder for a grid only (e.g. related products). */
export function ProductGridSkeleton({
  count = 4,
  className,
}: ProductGridSkeletonProps) {
  return (
    <div aria-hidden="true">
      <ul
        className={cn(
          "grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4",
          className,
        )}
      >
        {Array.from({ length: count }, (_, index) => (
          <li key={index} className="min-w-0">
            <SkeletonCard />
          </li>
        ))}
      </ul>
    </div>
  );
}
