import { ImageIcon, Type } from "lucide-react";
import { formatFileSize } from "@/lib/studio/format";
import { persistedCanvasStateSchema } from "@/lib/studio/canvas";
import { QUALITY_LABELS, SIDE_LABELS } from "@/lib/studio/constants";
import { describeDpi } from "@/lib/studio/quality";
import type { Json } from "@/types/database";

const QUALITY_TEXT_STYLES = {
  ok: "text-success",
  low: "font-bold text-danger",
  unknown: "text-muted-foreground",
} as const;

/**
 * Read-only summary of a custom-design order item's `design_snapshot`: layers
 * per side (front/back) with image resolution/DPI warnings and text content.
 */
export function OrderDesignSnapshot({ snapshot }: { snapshot: Json | null }) {
  if (snapshot == null) {
    return (
      <p className="text-xs leading-6 text-muted-foreground">
        لا يوجد تصميم محفوظ لهذا العنصر.
      </p>
    );
  }

  const parsed = persistedCanvasStateSchema.safeParse(snapshot);
  if (!parsed.success) {
    return (
      <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-6 text-amber-900">
        تعذّر قراءة تفاصيل التصميم المحفوظ. يمكنك معاينة ملفات التصميم وتحميلها
        أدناه.
      </p>
    );
  }

  const state = parsed.data;
  const sides = (["front", "back"] as const).filter(
    (side) => state[side].length > 0,
  );

  if (sides.length === 0) {
    return (
      <p className="text-xs leading-6 text-muted-foreground">
        التصميم المحفوظ لا يحتوي على أي عناصر.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {sides.map((side) => {
        const layers = state[side];
        return (
          <div key={side}>
            <p className="text-xs font-bold text-foreground">
              الوجه {SIDE_LABELS[side]}{" "}
              <span className="font-semibold text-muted-foreground">
                ({layers.length} {layers.length === 1 ? "عنصر" : "عناصر"})
              </span>
            </p>
            <ul className="mt-1.5 space-y-1.5">
              {layers.map((layer) =>
                layer.type === "image" ? (
                  <li
                    key={layer.id}
                    className="flex items-start gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-xs"
                  >
                    <ImageIcon
                      className="mt-0.5 size-4 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p
                        dir="ltr"
                        className="truncate text-start font-bold text-foreground"
                        title={layer.originalFilename}
                      >
                        {layer.originalFilename}
                      </p>
                      <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] leading-5 text-muted-foreground">
                        <span dir="ltr">
                          {layer.naturalWidth}×{layer.naturalHeight}px
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatFileSize(layer.fileSizeBytes)}</span>
                        <span aria-hidden="true">·</span>
                        <span className={QUALITY_TEXT_STYLES[layer.quality]}>
                          {describeDpi(layer.dpi, layer.quality)}
                          {layer.quality === "low"
                            ? ` — ${QUALITY_LABELS.low}`
                            : ""}
                        </span>
                      </p>
                    </div>
                  </li>
                ) : (
                  <li
                    key={layer.id}
                    className="flex items-start gap-2 rounded-lg border border-border bg-card px-2.5 py-2 text-xs"
                  >
                    <Type
                      className="mt-0.5 size-4 shrink-0 text-foreground"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="break-words font-bold text-foreground">
                        «{layer.text}»
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] leading-5 text-muted-foreground">
                        <span>حجم الخط: {layer.fontSize}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {layer.fontStyle === "bold" ? "عريض" : "عادي"}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          اللون:
                          <span
                            aria-hidden="true"
                            className="inline-block size-3 rounded-full border border-border"
                            style={{ backgroundColor: layer.fill }}
                          />
                          <span dir="ltr">{layer.fill}</span>
                        </span>
                      </p>
                    </div>
                  </li>
                ),
              )}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
