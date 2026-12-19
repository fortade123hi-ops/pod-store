"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { ProductPlaceholder } from "@/components/catalog/ProductPlaceholder";
import type { CatalogImage, GarmentType } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type ProductGalleryProps = {
  title: string;
  garmentType: GarmentType;
  /** Images to show for the currently selected colour (may be empty). */
  images: CatalogImage[];
  activeIndex: number;
  onSelectIndex: (index: number) => void;
  /** Tint used by the placeholder when there is no photo. */
  placeholderColorHex: string | null;
  placeholderColorName: string | null;
  badge?: ReactNode;
};

/** Product photo / placeholder with optional thumbnail strip. */
export function ProductGallery({
  title,
  garmentType,
  images,
  activeIndex,
  onSelectIndex,
  placeholderColorHex,
  placeholderColorName,
  badge,
}: ProductGalleryProps) {
  const activeImage = images[activeIndex] ?? null;

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] border border-border bg-muted sm:aspect-square">
        {activeImage ? (
          <Image
            src={activeImage.url}
            alt={activeImage.alt ?? title}
            fill
            sizes="(min-width: 1024px) 46vw, 100vw"
            className="object-cover"
            preload
          />
        ) : (
          <ProductPlaceholder
            title={title}
            garmentType={garmentType}
            colorHex={placeholderColorHex}
            colorName={placeholderColorName}
          />
        )}

        {badge && (
          <div className="absolute start-3 top-3 flex flex-wrap gap-1.5">
            {badge}
          </div>
        )}
      </div>

      {images.length > 1 && (
        <ul className="flex flex-wrap gap-2.5" aria-label="صور المنتج">
          {images.map((image, index) => {
            const active = index === activeIndex;
            return (
              <li key={image.id}>
                <button
                  type="button"
                  onClick={() => onSelectIndex(index)}
                  aria-label={`عرض الصورة ${index + 1} من ${images.length}`}
                  aria-pressed={active}
                  className={cn(
                    "relative size-18 overflow-hidden rounded-2xl border-2 bg-muted transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    active
                      ? "border-foreground"
                      : "border-transparent hover:border-border",
                  )}
                >
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="72px"
                    className="object-cover"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
