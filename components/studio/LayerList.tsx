"use client";

import { Check, Image as ImageIcon, Type } from "lucide-react";
import { SIDE_ADJECTIVES } from "@/lib/studio/constants";
import { describeDpi } from "@/lib/studio/quality";
import type { StudioLayer, StudioSide } from "@/lib/studio/types";
import { cn } from "@/lib/utils";

type LayerListProps = {
  layers: StudioLayer[];
  side: StudioSide;
  selectedId: string | null;
  onSelect: (id: string) => void;
  className?: string;
};

/**
 * Layers of the active side, top-most first, so the list matches the visual
 * stacking order on the canvas. Selecting a row selects it on the stage.
 */
export function LayerList({
  layers,
  side,
  selectedId,
  onSelect,
  className,
}: LayerListProps) {
  const ordered = layers.slice().reverse();

  return (
    <section
      aria-label={`عناصر الوجه ${SIDE_ADJECTIVES[side]}`}
      className={cn(
        "rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-5",
        className,
      )}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-extrabold">
          عناصر الوجه {SIDE_ADJECTIVES[side]}
        </h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground">
          {layers.length}
        </span>
      </div>

      {ordered.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border bg-muted/50 px-4 py-5 text-center text-xs leading-6 text-muted-foreground">
          لا توجد عناصر على هذا الوجه بعد. ارفع صورة أو أضف نصاً للبدء.
        </p>
      ) : (
        <ul className="space-y-2">
          {ordered.map((layer) => {
            const selected = layer.id === selectedId;
            const label =
              layer.type === "image"
                ? layer.originalFilename
                : layer.text.trim() || "نص فارغ";
            return (
              <li key={layer.id}>
                <button
                  type="button"
                  onClick={() => onSelect(layer.id)}
                  aria-current={selected ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-start text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                    selected
                      ? "border-brand bg-brand-soft"
                      : "border-border bg-background hover:bg-muted",
                  )}
                >
                  <span
                    className={cn(
                      "grid size-8 shrink-0 place-items-center rounded-xl",
                      selected
                        ? "bg-brand text-brand-foreground"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {layer.type === "image" ? (
                      <ImageIcon className="size-4" aria-hidden="true" />
                    ) : (
                      <Type className="size-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold">{label}</span>
                    <span className="block text-[11px] leading-5 text-muted-foreground">
                      {layer.type === "image" ? (
                        <>
                          <span
                            dir="ltr"
                            className="font-semibold tabular-nums text-foreground"
                          >
                            {layer.naturalWidth}×{layer.naturalHeight}
                          </span>{" "}
                          بكسل · {describeDpi(layer.dpi, layer.quality)}
                        </>
                      ) : (
                        <>نص · حجم {layer.fontSize}</>
                      )}
                      {Math.abs(layer.rotation) >= 0.5 && (
                        <>
                          {" "}
                          · دوران{" "}
                          <span
                            dir="ltr"
                            className="font-semibold tabular-nums text-foreground"
                          >
                            {Math.round(layer.rotation)}°
                          </span>
                        </>
                      )}
                    </span>
                  </span>
                  {selected && (
                    <Check
                      className="size-4 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
