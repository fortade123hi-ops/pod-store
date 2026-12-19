import Link from "next/link";
import { SearchX, Shirt } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

type CatalogEmptyProps = {
  /** `filtered`: products exist but none match; `empty`: no products at all. */
  variant: "filtered" | "empty";
  /** Link that clears the active filters (only used for `filtered`). */
  resetHref?: string;
};

/** Shown when there is nothing to list. */
export function CatalogEmpty({ variant, resetHref = "/shop" }: CatalogEmptyProps) {
  const filtered = variant === "filtered";
  return (
    <div className="flex flex-col items-center rounded-[2rem] border border-dashed border-border bg-card px-6 py-14 text-center sm:py-16">
      <span className="grid size-16 place-items-center rounded-3xl bg-muted text-muted-foreground">
        {filtered ? (
          <SearchX className="size-8" aria-hidden="true" />
        ) : (
          <Shirt className="size-8" aria-hidden="true" />
        )}
      </span>
      <h2 className="mt-5 text-xl font-extrabold sm:text-2xl">
        {filtered ? "لا توجد منتجات مطابقة" : "لا توجد منتجات متاحة حالياً"}
      </h2>
      <p className="mt-3 max-w-md leading-8 text-muted-foreground">
        {filtered
          ? "جرّب تغيير التصنيف أو نوع المنتج، أو اعرض كل المنتجات."
          : "نعمل على تجهيز التشكيلة. في هذه الأثناء يمكنك تصميم قطعتك الخاصة في الاستوديو."}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-2">
        {filtered ? (
          <Link href={resetHref} className={buttonVariants({ variant: "secondary" })}>
            عرض كل المنتجات
          </Link>
        ) : (
          <Link href="/studio" className={buttonVariants({})}>
            افتح استوديو التصميم
          </Link>
        )}
      </div>
    </div>
  );
}
