import { cn } from "@/lib/utils";

type SkeletonProps = {
  className?: string;
  label?: string;
};

/** Generic loading placeholder for admin pages (use inside Suspense). */
export function AdminPageSkeleton({
  className,
  label = "جارٍ تحميل البيانات…",
}: SkeletonProps) {
  return (
    <div role="status" aria-live="polite" className={cn("space-y-6", className)}>
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" className="space-y-6">
        <div className="space-y-3">
          <div className="h-8 w-48 animate-pulse rounded-xl bg-muted" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded-full bg-muted" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-border bg-card"
            />
          ))}
        </div>
        <div className="h-72 animate-pulse rounded-2xl border border-border bg-card" />
      </div>
    </div>
  );
}

/** Placeholder for the dashboard shell while the admin session resolves. */
export function AdminShellSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="min-h-screen bg-muted/30"
    >
      <span className="sr-only">جارٍ التحقق من صلاحيات الدخول…</span>
      <div aria-hidden="true">
        <div className="h-16 border-b border-border bg-card" />
        <div className="mx-auto flex w-full max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:px-8">
          <div className="hidden w-60 shrink-0 space-y-2 lg:block">
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="h-11 animate-pulse rounded-xl bg-muted"
              />
            ))}
          </div>
          <div className="min-w-0 flex-1 space-y-4">
            <div className="h-9 w-52 animate-pulse rounded-xl bg-muted" />
            <div className="h-64 animate-pulse rounded-2xl border border-border bg-card" />
          </div>
        </div>
      </div>
    </div>
  );
}
