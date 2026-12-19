import { cn } from "@/lib/utils";

/** Loading placeholder for the cart (Suspense fallback + pre-hydration state). */
export function CartSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" aria-live="polite" className={cn(className)}>
      <span className="sr-only">جارٍ تحميل سلة التسوق…</span>
      <div
        aria-hidden="true"
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]"
      >
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="h-5 w-28 animate-pulse rounded-full bg-muted" />
            <div className="h-8 w-24 animate-pulse rounded-full bg-muted" />
          </div>
          {Array.from({ length: 2 }, (_, index) => (
            <div
              key={index}
              className="flex gap-3 rounded-3xl border border-border bg-card p-3 sm:gap-4 sm:p-4"
            >
              <div className="size-20 shrink-0 animate-pulse rounded-2xl bg-muted sm:size-24" />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="h-4 w-2/3 animate-pulse rounded-full bg-muted" />
                <div className="h-3 w-1/2 animate-pulse rounded-full bg-muted" />
                <div className="mt-auto flex items-center justify-between gap-3">
                  <div className="h-10 w-32 animate-pulse rounded-full bg-muted" />
                  <div className="h-5 w-16 animate-pulse rounded-full bg-muted" />
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="rounded-3xl border border-border bg-card p-5 shadow-soft sm:p-6">
          <div className="h-5 w-28 animate-pulse rounded-full bg-muted" />
          <div className="mt-5 space-y-3">
            <div className="h-4 w-full animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-full animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-3/4 animate-pulse rounded-full bg-muted" />
          </div>
          <div className="mt-6 h-12 w-full animate-pulse rounded-full bg-muted" />
        </div>
      </div>
    </div>
  );
}
