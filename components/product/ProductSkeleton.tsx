import { Container } from "@/components/ui/Container";

/** Loading placeholder matching the product page layout. */
export function ProductSkeleton() {
  return (
    <Container className="py-6 sm:py-10" role="status" aria-live="polite">
      <span className="sr-only">جارٍ تحميل المنتج…</span>
      <div aria-hidden="true">
        <div className="h-4 w-48 animate-pulse rounded-full bg-muted" />

        <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
          <div className="aspect-[4/5] animate-pulse rounded-[2rem] bg-muted sm:aspect-square" />

          <div className="space-y-4">
            <div className="h-3 w-36 animate-pulse rounded-full bg-muted" />
            <div className="h-8 w-3/4 animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-full animate-pulse rounded-full bg-muted" />
            <div className="h-4 w-2/3 animate-pulse rounded-full bg-muted" />
            <div className="space-y-2 pt-2">
              <div className="h-8 w-28 animate-pulse rounded-full bg-muted" />
              <div className="h-3.5 w-36 animate-pulse rounded-full bg-muted" />
            </div>
            <div className="flex gap-2.5 border-t border-border pt-6">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  className="size-12 animate-pulse rounded-full bg-muted"
                />
              ))}
            </div>
            <div className="flex gap-2">
              {Array.from({ length: 5 }, (_, index) => (
                <div
                  key={index}
                  className="h-11 w-14 animate-pulse rounded-2xl bg-muted"
                />
              ))}
            </div>
            <div className="flex flex-col gap-3 pt-2 sm:flex-row">
              <div className="h-12 animate-pulse rounded-full bg-muted sm:w-40" />
              <div className="h-12 flex-1 animate-pulse rounded-full bg-muted" />
            </div>
          </div>
        </div>
      </div>
    </Container>
  );
}
