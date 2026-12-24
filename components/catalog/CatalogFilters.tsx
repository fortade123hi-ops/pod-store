import Link from "next/link";
import { SlidersHorizontal } from "lucide-react";
import { PRODUCT_KIND_LABELS } from "@/lib/catalog/constants";
import {
  buildShopHref,
  type CatalogFilterState,
  type CatalogKindFilter,
} from "@/lib/catalog/filters";
import type { CatalogCategory, CatalogProduct } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type CatalogFiltersProps = {
  categories: CatalogCategory[];
  products: CatalogProduct[];
  filters: CatalogFilterState;
};

const chipBase =
  "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-10 sm:px-4";
const chipActive = "border-foreground bg-foreground text-background";
const chipIdle =
  "border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground";

function Count({ value, active }: { value: number; active: boolean }) {
  return (
    <span
      className={cn(
        "grid min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold tabular-nums",
        active ? "bg-background/20 text-background" : "bg-muted text-muted-foreground",
      )}
    >
      {value}
    </span>
  );
}

/**
 * Filter chips rendered as plain links, so the catalog works without
 * JavaScript and every filtered view is linkable and cacheable.
 */
export function CatalogFilters({
  categories,
  products,
  filters,
}: CatalogFiltersProps) {
  const kindOptions: Array<{ value: CatalogKindFilter; label: string }> = [
    { value: "all", label: "الكل" },
    { value: "ready_made", label: PRODUCT_KIND_LABELS.ready_made },
    { value: "blank", label: PRODUCT_KIND_LABELS.blank },
  ];

  // Counts for the kind row ignore the kind filter but respect the category.
  const inCategory = products.filter(
    (product) =>
      filters.category === null || product.category?.slug === filters.category,
  );
  // Counts for the category row respect the kind filter.
  const inKind = products.filter(
    (product) => filters.kind === "all" || product.kind === filters.kind,
  );

  const kindCounts: Record<CatalogKindFilter, number> = {
    all: inCategory.length,
    ready_made: inCategory.filter((p) => p.kind === "ready_made").length,
    blank: inCategory.filter((p) => p.kind === "blank").length,
  };

  const categoryCounts = new Map<string, number>();
  for (const category of categories) {
    categoryCounts.set(
      category.slug,
      inKind.filter((p) => p.category?.slug === category.slug).length,
    );
  }

  return (
    <section
      aria-label="تصفية المنتجات"
      className="rounded-3xl border border-border bg-card p-4 sm:p-5"
    >
      <div className="flex flex-col gap-4">
        <div>
          <h2 className="flex items-center gap-2 text-xs font-bold text-muted-foreground">
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            نوع المنتج
          </h2>
          <ul className="mt-2.5 flex flex-wrap gap-2">
            {kindOptions.map((option) => {
              const active = filters.kind === option.value;
              return (
                <li key={option.value}>
                  <Link
                    href={buildShopHref({
                      kind: option.value,
                      category: filters.category,
                    })}
                    scroll={false}
                    aria-current={active ? "true" : undefined}
                    className={cn(chipBase, active ? chipActive : chipIdle)}
                  >
                    {option.label}
                    <Count value={kindCounts[option.value]} active={active} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>

        {categories.length > 0 && (
          <div className="border-t border-border pt-4">
            <h2 className="text-xs font-bold text-muted-foreground">
              التصنيف
            </h2>
            <ul className="mt-2.5 flex flex-wrap gap-2">
              <li>
                <Link
                  href={buildShopHref({ kind: filters.kind, category: null })}
                  scroll={false}
                  aria-current={filters.category === null ? "true" : undefined}
                  className={cn(
                    chipBase,
                    filters.category === null ? chipActive : chipIdle,
                  )}
                >
                  كل التصنيفات
                  <Count value={inKind.length} active={filters.category === null} />
                </Link>
              </li>
              {categories.map((category) => {
                const active = filters.category === category.slug;
                return (
                  <li key={category.id}>
                    <Link
                      href={buildShopHref({
                        kind: filters.kind,
                        category: category.slug,
                      })}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn(chipBase, active ? chipActive : chipIdle)}
                    >
                      {category.name}
                      <Count
                        value={categoryCounts.get(category.slug) ?? 0}
                        active={active}
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
