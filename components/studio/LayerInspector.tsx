"use client";

import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  BringToFront,
  Check,
  Copy,
  Image as ImageIcon,
  RotateCcw,
  SendToBack,
  Trash2,
  TriangleAlert,
  Type,
} from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { contrastColor } from "@/lib/color";
import {
  MAX_TEXT_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_TEXT_FONT_SIZE,
  STUDIO_FONTS,
  TEXT_COLOR_SWATCHES,
} from "@/lib/studio/constants";
import { formatFileSize } from "@/lib/studio/format";
import {
  computePlacedSizeCm,
  describeDpi,
  type PrintArea,
} from "@/lib/studio/quality";
import type {
  ImageLayer,
  StudioFontId,
  StudioTextAlign,
  StudioLayer,
  TextLayer,
} from "@/lib/studio/types";
import { cn } from "@/lib/utils";

export type TextStylePatch = Partial<
  Pick<TextLayer, "fontSize" | "fontFamily" | "fill" | "fontStyle" | "align">
>;

type LayerInspectorProps = {
  layer: StudioLayer | null;
  area: PrintArea;
  canMoveForward: boolean;
  canMoveBackward: boolean;
  onTextChange: (text: string) => void;
  onTextStyleChange: (patch: TextStylePatch) => void;
  onRotationChange: (rotation: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: "forward" | "backward") => void;
};

const inputClass =
  "w-full rounded-2xl border border-border bg-background px-3.5 text-sm text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand";

const ALIGN_OPTIONS: readonly {
  value: StudioTextAlign;
  label: string;
  icon: typeof AlignRight;
}[] = [
  { value: "right", label: "محاذاة لليمين", icon: AlignRight },
  { value: "center", label: "توسيط", icon: AlignCenter },
  { value: "left", label: "محاذاة لليسار", icon: AlignLeft },
];

function ImageDetails({
  layer,
  area,
}: {
  layer: ImageLayer;
  area: PrintArea;
}) {
  const placed = computePlacedSizeCm(layer.width, layer.height, area);
  const formatCm = (value: number) =>
    value > 0 ? `≈ ${value.toFixed(1)}` : "—";

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-muted/50 p-3">
        <p className="break-words text-sm font-bold">{layer.originalFilename}</p>
        <p className="mt-1 text-xs text-muted-foreground">
          {formatFileSize(layer.fileSizeBytes)}
        </p>
      </div>

      <dl className="grid grid-cols-2 gap-2">
        <div className="rounded-2xl border border-border bg-background px-3 py-2.5">
          <dt className="text-[11px] font-semibold text-muted-foreground">
            العرض الأصلي
          </dt>
          <dd className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground">
            <span dir="ltr">{layer.naturalWidth}</span> بكسل
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-background px-3 py-2.5">
          <dt className="text-[11px] font-semibold text-muted-foreground">
            الارتفاع الأصلي
          </dt>
          <dd className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground">
            <span dir="ltr">{layer.naturalHeight}</span> بكسل
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-background px-3 py-2.5">
          <dt className="text-[11px] font-semibold text-muted-foreground">
            العرض على القطعة
          </dt>
          <dd className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground">
            <span dir="ltr">{formatCm(placed.widthCm)}</span> سم
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-background px-3 py-2.5">
          <dt className="text-[11px] font-semibold text-muted-foreground">
            الارتفاع على القطعة
          </dt>
          <dd className="mt-0.5 text-xs font-extrabold tabular-nums text-foreground">
            <span dir="ltr">{formatCm(placed.heightCm)}</span> سم
          </dd>
        </div>
      </dl>

      <p
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold",
          layer.quality === "ok"
            ? "bg-brand-soft text-brand"
            : layer.quality === "low"
              ? "bg-warning/10 text-warning"
              : "bg-muted text-muted-foreground",
        )}
      >
        {layer.quality === "ok" ? (
          <Check className="size-3.5" aria-hidden="true" />
        ) : (
          <TriangleAlert className="size-3.5" aria-hidden="true" />
        )}
        {describeDpi(layer.dpi, layer.quality)}
      </p>

      {layer.quality === "low" && (
        <p className="text-xs leading-6 text-muted-foreground">
          يمكنك تصغير الصورة على القطعة لتحسين دقة الطباعة، أو المتابعة كما هي
          دون مشكلة — التنبيه لا يمنع الطلب.
        </p>
      )}
    </div>
  );
}

function RotationControl({
  rotation,
  onRotationChange,
}: {
  rotation: number;
  onRotationChange: (rotation: number) => void;
}) {
  const rounded = Math.round(rotation);

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor="studio-layer-rotation" className="text-xs font-bold">
          زاوية الدوران
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onRotationChange(0)}
            disabled={Math.abs(rotation) < 0.01}
            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
          >
            <RotateCcw className="size-3" aria-hidden="true" />
            تصفير
          </button>
          <span
            dir="ltr"
            aria-live="polite"
            className="min-w-14 rounded-full bg-muted px-2.5 py-0.5 text-center text-[11px] font-extrabold tabular-nums text-foreground"
          >
            {rounded}°
          </span>
        </div>
      </div>
      <input
        id="studio-layer-rotation"
        type="range"
        min={-180}
        max={180}
        step={1}
        value={rounded}
        aria-valuetext={`${rounded} درجة`}
        onChange={(event) => onRotationChange(Number(event.target.value))}
        className="h-2 w-full cursor-pointer accent-brand"
      />
      <p className="mt-1.5 text-[11px] leading-5 text-muted-foreground">
        يمكنك أيضاً تدوير العنصر بسحب المقبض الدائري في المعاينة. استخدم أسهم
        لوحة المفاتيح للتدوير بدرجة واحدة، أو زر «تصفير» لإعادة العنصر لوضعه
        الأصلي. القيم من <span dir="ltr">-180°</span> إلى{" "}
        <span dir="ltr">180°</span>.
      </p>
    </div>
  );
}

function TextControls({
  layer,
  onTextChange,
  onTextStyleChange,
}: {
  layer: TextLayer;
  onTextChange: (text: string) => void;
  onTextStyleChange: (patch: TextStylePatch) => void;
}) {
  return (
    <div className="space-y-4">
      <div>
        <label
          htmlFor="studio-layer-text"
          className="mb-1.5 block text-xs font-bold"
        >
          نص الطباعة
        </label>
        <textarea
          id="studio-layer-text"
          dir="auto"
          rows={2}
          maxLength={MAX_TEXT_LENGTH}
          value={layer.text}
          onChange={(event) => onTextChange(event.target.value)}
          className={cn(inputClass, "resize-y py-2.5 leading-7")}
          placeholder="اكتب النص الذي تريد طباعته"
        />
      </div>

      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2">
        <div>
          <label
            htmlFor="studio-layer-font"
            className="mb-1.5 block text-xs font-bold"
          >
            نوع الخط
          </label>
          <select
            id="studio-layer-font"
            value={layer.fontFamily}
            onChange={(event) =>
              onTextStyleChange({
                fontFamily: event.target.value as StudioFontId,
              })
            }
            className={cn(inputClass, "h-11")}
          >
            {STUDIO_FONTS.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          aria-pressed={layer.fontStyle === "bold"}
          aria-label="نص عريض"
          title="نص عريض"
          onClick={() =>
            onTextStyleChange({
              fontStyle: layer.fontStyle === "bold" ? "normal" : "bold",
            })
          }
          className={cn(
            "grid size-11 place-items-center rounded-2xl border-2 transition-colors",
            layer.fontStyle === "bold"
              ? "border-foreground bg-foreground text-background"
              : "border-border bg-background text-foreground hover:border-foreground/40",
          )}
        >
          <Bold className="size-4" aria-hidden="true" />
        </button>
      </div>

      <div>
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <label htmlFor="studio-layer-size" className="text-xs font-bold">
            حجم الخط
          </label>
          <span
            dir="ltr"
            className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-bold tabular-nums text-muted-foreground"
          >
            {layer.fontSize}
          </span>
        </div>
        <input
          id="studio-layer-size"
          type="range"
          min={MIN_TEXT_FONT_SIZE}
          max={MAX_TEXT_FONT_SIZE}
          step={1}
          value={layer.fontSize}
          onChange={(event) =>
            onTextStyleChange({ fontSize: Number(event.target.value) })
          }
          className="h-2 w-full cursor-pointer accent-brand"
        />
      </div>

      <div>
        <p id="studio-layer-align-label" className="mb-1.5 text-xs font-bold">
          محاذاة النص
        </p>
        <div
          role="group"
          aria-labelledby="studio-layer-align-label"
          className="grid grid-cols-3 gap-1.5"
        >
          {ALIGN_OPTIONS.map((option) => {
            const Icon = option.icon;
            const pressed = layer.align === option.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-label={option.label}
                aria-pressed={pressed}
                title={option.label}
                onClick={() => onTextStyleChange({ align: option.value })}
                className={cn(
                  "grid h-10 place-items-center rounded-xl border-2 transition-colors",
                  pressed
                    ? "border-foreground bg-foreground text-background"
                    : "border-border bg-background text-foreground hover:border-foreground/40",
                )}
              >
                <Icon className="size-4" aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <p id="studio-layer-color-label" className="mb-2 text-xs font-bold">
          لون النص
        </p>
        <div
          role="group"
          aria-labelledby="studio-layer-color-label"
          className="flex flex-wrap items-center gap-2"
        >
          {TEXT_COLOR_SWATCHES.map((swatch) => {
            const pressed =
              layer.fill.toLowerCase() === swatch.hex.toLowerCase();
            return (
              <button
                key={swatch.hex}
                type="button"
                aria-label={`لون ${swatch.name}`}
                aria-pressed={pressed}
                title={swatch.name}
                onClick={() => onTextStyleChange({ fill: swatch.hex })}
                className={cn(
                  "grid size-8 place-items-center rounded-full border-2 border-black/10 transition-shadow",
                  pressed &&
                    "ring-2 ring-brand ring-offset-2 ring-offset-background",
                )}
                style={{ backgroundColor: swatch.hex }}
              >
                {pressed && (
                  <Check
                    className="size-4"
                    strokeWidth={3}
                    style={{ color: contrastColor(swatch.hex) }}
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
          <label className="inline-flex items-center gap-1.5">
            <input
              type="color"
              aria-label="لون مخصص"
              title="لون مخصص"
              value={layer.fill}
              onChange={(event) =>
                onTextStyleChange({ fill: event.target.value })
              }
              className="h-8 w-10 cursor-pointer rounded-xl border border-border bg-background p-1"
            />
            <span className="text-[11px] font-semibold text-muted-foreground">
              مخصص
            </span>
          </label>
        </div>
      </div>
    </div>
  );
}

/**
 * Sidebar card showing editable properties + ordering/removal actions for the
 * currently selected layer (or the empty-selection hint).
 */
export function LayerInspector({
  layer,
  area,
  canMoveForward,
  canMoveBackward,
  onTextChange,
  onTextStyleChange,
  onRotationChange,
  onDuplicate,
  onDelete,
  onMove,
}: LayerInspectorProps) {
  if (!layer) return null;

  return (
    <section
      aria-label="خصائص العنصر المحدد"
      className="rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-5"
    >
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          {layer.type === "image" ? (
            <ImageIcon className="size-4 text-brand" aria-hidden="true" />
          ) : (
            <Type className="size-4 text-brand" aria-hidden="true" />
          )}
          العنصر المحدد
        </h2>
        <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
          {layer.type === "image" ? "صورة" : "نص"}
        </span>
      </div>

      {layer.type === "image" ? (
        <ImageDetails layer={layer} area={area} />
      ) : (
        <TextControls
          layer={layer}
          onTextChange={onTextChange}
          onTextStyleChange={onTextStyleChange}
        />
      )}

      <div className="mt-4 border-t border-border pt-4">
        <RotationControl
          rotation={layer.rotation}
          onRotationChange={onRotationChange}
        />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onDuplicate}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <Copy className="size-4" aria-hidden="true" />
          تكرار
        </button>
        <button
          type="button"
          onClick={onDelete}
          className={buttonVariants({
            variant: "outline",
            size: "sm",
            className: "text-danger hover:bg-danger/10 hover:text-danger",
          })}
        >
          <Trash2 className="size-4" aria-hidden="true" />
          حذف
        </button>
        <button
          type="button"
          onClick={() => onMove("forward")}
          disabled={!canMoveForward}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <BringToFront className="size-4" aria-hidden="true" />
          نقله للأمام
        </button>
        <button
          type="button"
          onClick={() => onMove("backward")}
          disabled={!canMoveBackward}
          className={buttonVariants({ variant: "outline", size: "sm" })}
        >
          <SendToBack className="size-4" aria-hidden="true" />
          نقله للخلف
        </button>
      </div>
    </section>
  );
}
