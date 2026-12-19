/** Loading placeholder matching the studio workspace layout (canvas + sidebar). */
export function StudioSkeleton() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="grid animate-pulse gap-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start"
    >
      <span className="sr-only">جارٍ تجهيز استوديو التصميم…</span>
      <div aria-hidden="true" className="min-w-0 space-y-4">
        <div className="rounded-3xl border border-border bg-card p-3 shadow-soft sm:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div className="h-11 w-44 rounded-full bg-muted" />
            <div className="h-9 w-32 rounded-full bg-muted" />
          </div>
          <div className="aspect-[5/6] w-full rounded-3xl bg-muted" />
          <div className="mt-3 flex gap-2">
            <div className="h-11 w-32 rounded-full bg-muted" />
            <div className="h-11 w-28 rounded-full bg-muted" />
          </div>
          <div className="mt-3 h-4 w-4/5 rounded-full bg-muted" />
        </div>
      </div>
      <div aria-hidden="true" className="min-w-0 space-y-4">
        <div className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-soft">
          <div className="h-5 w-24 rounded-full bg-muted" />
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="h-11 rounded-2xl bg-muted" />
            <div className="h-11 rounded-2xl bg-muted" />
          </div>
          <div className="h-5 w-28 rounded-full bg-muted" />
          <div className="flex gap-2.5">
            <div className="size-11 rounded-full bg-muted" />
            <div className="size-11 rounded-full bg-muted" />
          </div>
          <div className="h-5 w-24 rounded-full bg-muted" />
          <div className="flex gap-2">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="h-10 w-12 rounded-2xl bg-muted" />
            ))}
          </div>
          <div className="h-12 w-full rounded-full bg-muted" />
        </div>
        <div className="h-40 rounded-3xl border border-border bg-card shadow-soft" />
      </div>
    </div>
  );
}
