"use client";

import { useState } from "react";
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
  X,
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
  stageHeightFromCm,
  stageWidthFromCm,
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
  onImageSizeChange: (width: number, height: number) => void;
  onRotationChange: (rotation: number) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onMove: (direction: "forward" | "backward") => void;
  /** Mobile-only dismiss handler for the fixed properties sheet. */
  onClose?: () => void;
};

const inputClass =
  "w-full rounded-2xl border border-border bg-background px-3.5 text-base text-foreground shadow-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:text-sm";

const ALIGN_OPTIONS: readonly {
  value: StudioTextAlign;
  label: string;
  icon: typeof AlignRight;
}[] = [
  { value: "right", label: "محاذاة لليمين", icon: AlignRight },
  { value: "center", label: "توسيط", icon: AlignCenter },
  { value: "left", label: "محاذاة لليسار", icon: AlignLeft },
];

function clampValue(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function DimensionField({
  id,
  label,
  valueCm,
  minCm,
  maxCm,
  onCommit,
}: {
  id: string;
  label: string;
  valueCm: number;
  minCm: number;
  maxCm: number;
  onCommit: (valueCm: number) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const display = valueCm > 0 ? valueCm.toFixed(1) : "";
  const shown = draft ?? display;

  function commit(raw: string) {
    const parsed = Number(raw.replace(",", ".").trim());
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setDraft(null);
      return;
    }
    onCommit(clampValue(parsed, minCm, maxCm));
    setDraft(null);
  }

  return (
    <div className="min-w-0">
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11px] font-semibold text-muted-foreground"
      >
        {label}
      </label>
      <div dir="ltr" className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={shown}
          onChange={(event) => {
            const raw = event.target.value;
            setDraft(raw);
            const parsed = Number(raw.replace(",", ".").trim());
            if (raw.trim() !== "" && Number.isFinite(parsed) && parsed > 0) {
              onCommit(clampValue(parsed, minCm, maxCm));
            }
          }}
          onBlur={(event) => commit(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              commit(event.currentTarget.value);
              event.currentTarget.blur();
            } else if (event.key === "Escape") {
              setDraft(null);
              event.currentTarget.blur();
            }
          }}
          className="h-12 w-full rounded-2xl border border-border bg-background ps-3 pe-9 text-base font-extrabold tabular-nums text-foreground shadow-sm transition-colors focus-visible:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-11 sm:text-sm"
        />
        <span className="pointer-events-none absolute inset-y-0 end-3 flex items-center text-[11px] font-semibold text-muted-foreground">
          سم
        </span>
      </div>
    </div>
  );
}

function ImageDetails({
  layer,
  area,
  onImageSizeChange,
}: {
  layer: ImageLayer;
  area: PrintArea;
  onImageSizeChange: (width: number, height: number) => void;
}) {
  const placed = computePlacedSizeCm(layer.width, layer.height, area);
  const aspect =
    layer.naturalWidth > 0 && layer.naturalHeight > 0
      ? layer.naturalWidth / layer.naturalHeight
      : layer.height > 0
        ? layer.width / layer.height
        : 1;
  const safeAspect = aspect > 0 ? aspect : 1;
  const minStage = 8;
  const maxWidthStage = Math.min(area.width, area.height * safeAspect);
  const minWidthStage = Math.min(
    maxWidthStage,
    Math.max(minStage, minStage * safeAspect),
  );
  const maxHeightStage = Math.min(area.height, area.width / safeAspect);
  const minHeightStage = Math.min(
    maxHeightStage,
    Math.max(minStage, minStage / safeAspect),
  );
  const minWidthCm = computePlacedSizeCm(
    minWidthStage,
    minWidthStage / safeAspect,
    area,
  ).widthCm;
  const maxWidthCm = computePlacedSizeCm(
    maxWidthStage,
    maxWidthStage / safeAspect,
    area,
  ).widthCm;
  const minHeightCm = computePlacedSizeCm(
    minHeightStage * safeAspect,
    minHeightStage,
    area,
  ).heightCm;
  const maxHeightCm = computePlacedSizeCm(
    maxHeightStage * safeAspect,
    maxHeightStage,
    area,
  ).heightCm;
  const printableMaxWidthCm = area.widthIn * 2.54;
  const printableMaxHeightCm = area.heightIn * 2.54;

  function handleWidthCm(widthCm: number) {
    const clampedCm = clampValue(widthCm, minWidthCm, maxWidthCm);
    const width = clampValue(
      stageWidthFromCm(clampedCm, area),
      minWidthStage,
      maxWidthStage,
    );
    onImageSizeChange(width, width / safeAspect);
  }

  function handleHeightCm(heightCm: number) {
    const clampedCm = clampValue(heightCm, minHeightCm, maxHeightCm);
    const height = clampValue(
      stageHeightFromCm(clampedCm, area),
      minHeightStage,
      maxHeightStage,
    );
    onImageSizeChange(height * safeAspect, height);
  }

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
      </dl>

      <div className="rounded-2xl border border-border bg-muted/30 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <p className="text-xs font-bold">الحجم على القطعة</p>
          <span className="text-[10px] font-semibold text-muted-foreground">
            نسبة الصورة محفوظة تلقائياً
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <DimensionField
            id="studio-layer-width"
            label="العرض على القطعة"
            valueCm={placed.widthCm}
            minCm={minWidthCm}
            maxCm={maxWidthCm}
            onCommit={handleWidthCm}
          />
          <DimensionField
            id="studio-layer-height"
            label="الارتفاع على القطعة"
            valueCm={placed.heightCm}
            minCm={minHeightCm}
            maxCm={maxHeightCm}
            onCommit={handleHeightCm}
          />
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
          عدّل العرض أو الارتفاع بالسنتيمتر وسيتغير الحجم على المعاينة فوراً.
          أقصى مساحة طباعة:{" "}
          <span dir="ltr" className="font-semibold tabular-nums">
            {printableMaxWidthCm.toFixed(1)} × {printableMaxHeightCm.toFixed(1)}
          </span>{" "}
          سم.
        </p>
      </div>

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
            className="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-[11px] font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:pointer-events-none disabled:opacity-40"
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
        className="h-11 w-full cursor-pointer accent-brand"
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
            className={cn(inputClass, "h-12 sm:h-11")}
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
          className="h-11 w-full cursor-pointer accent-brand"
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
                  "grid h-11 place-items-center rounded-xl border-2 transition-colors",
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
                className="group grid size-11 place-items-center rounded-full transition-shadow"
              >
                <span
                  aria-hidden="true"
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
                </span>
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
              className="h-11 w-12 cursor-pointer rounded-xl border border-border bg-background p-1"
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
 * Properties + ordering/removal actions for the selected layer. On desktop it
 * sits next to the preview; on smaller screens it becomes a compact bottom
 * sheet so the design stays visible while editing.
 */
export function LayerInspector({
  layer,
  area,
  canMoveForward,
  canMoveBackward,
  onTextChange,
  onTextStyleChange,
  onImageSizeChange,
  onRotationChange,
  onDuplicate,
  onDelete,
  onMove,
  onClose,
}: LayerInspectorProps) {
  if (!layer) return null;

  return (
    <section
      aria-label="خصائص العنصر المحدد"
      className="rounded-3xl border border-border bg-card p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-soft sm:p-5 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))] lg:pb-5 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-[60] max-lg:max-h-[46svh] max-lg:overflow-y-auto max-lg:overscroll-contain max-lg:rounded-b-none max-lg:rounded-t-3xl max-lg:border-x-0 max-lg:border-b-0 max-lg:shadow-[0_-18px_40px_-20px_rgb(0_0_0/0.35)]"
    >
      <div
        aria-hidden="true"
        className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-border lg:hidden"
      />
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-extrabold">
          {layer.type === "image" ? (
            <ImageIcon className="size-4 text-brand" aria-hidden="true" />
          ) : (
            <Type className="size-4 text-brand" aria-hidden="true" />
          )}
          العنصر المحدد
        </h2>
        <div className="flex items-center gap-1.5">
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-bold text-muted-foreground">
            {layer.type === "image" ? "صورة" : "نص"}
          </span>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق خصائص العنصر"
              title="إغلاق"
              className="grid size-11 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand lg:hidden"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {layer.type === "image" ? (
        <ImageDetails
          key={layer.id}
          layer={layer}
          area={area}
          onImageSizeChange={onImageSizeChange}
        />
      ) : (
        <TextControls
          key={layer.id}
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
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <Copy className="size-4" aria-hidden="true" />
          تكرار
        </button>
        <button
          type="button"
          onClick={onDelete}
          className={buttonVariants({
            variant: "outline",
            size: "md",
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
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <BringToFront className="size-4" aria-hidden="true" />
          نقله للأمام
        </button>
        <button
          type="button"
          onClick={() => onMove("backward")}
          disabled={!canMoveBackward}
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          <SendToBack className="size-4" aria-hidden="true" />
          نقله للخلف
        </button>
      </div>
    </section>
  );
}
