import { GREAT_PRINT_DPI, MIN_PRINT_DPI } from "@/lib/studio/constants";
import type { DesignQuality } from "@/lib/studio/types";

export type PrintArea = {
  /** Printable rectangle in stage units (600×720 space). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Physical size of the printable rectangle in inches. */
  widthIn: number;
  heightIn: number;
};

/**
 * Effective print resolution of an image placed at `placedWidth × placedHeight`
 * stage units. Uses the lower of horizontal and vertical DPI so non-proportional
 * placements are judged conservatively.
 */
export function computePrintDpi(
  naturalWidth: number,
  naturalHeight: number,
  placedWidth: number,
  placedHeight: number,
  area: PrintArea,
): number {
  if (
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    placedWidth <= 0 ||
    placedHeight <= 0 ||
    area.width <= 0 ||
    area.height <= 0
  ) {
    return 0;
  }
  const widthInches = (placedWidth / area.width) * area.widthIn;
  const heightInches = (placedHeight / area.height) * area.heightIn;
  const dpiX = naturalWidth / widthInches;
  const dpiY = naturalHeight / heightInches;
  return Math.max(0, Math.min(dpiX, dpiY));
}

/**
 * Physical print size (cm) of a layer placed inside the printable area.
 * Stage units are converted through the area's inch dimensions.
 */
export function computePlacedSizeCm(
  placedWidth: number,
  placedHeight: number,
  area: PrintArea,
): { widthCm: number; heightCm: number } {
  if (area.width <= 0 || area.height <= 0) {
    return { widthCm: 0, heightCm: 0 };
  }
  return {
    widthCm: (placedWidth / area.width) * area.widthIn * 2.54,
    heightCm: (placedHeight / area.height) * area.heightIn * 2.54,
  };
}

/** Convert a physical width in centimetres to stage units for the area. */
export function stageWidthFromCm(widthCm: number, area: PrintArea): number {
  if (
    !Number.isFinite(widthCm) ||
    widthCm <= 0 ||
    area.width <= 0 ||
    area.widthIn <= 0
  ) {
    return 0;
  }
  return (widthCm / 2.54 / area.widthIn) * area.width;
}

/** Convert a physical height in centimetres to stage units for the area. */
export function stageHeightFromCm(heightCm: number, area: PrintArea): number {
  if (
    !Number.isFinite(heightCm) ||
    heightCm <= 0 ||
    area.height <= 0 ||
    area.heightIn <= 0
  ) {
    return 0;
  }
  return (heightCm / 2.54 / area.heightIn) * area.height;
}

/** Classify a DPI value into the DB enum (`ok` ≥ 150 DPI, otherwise `low`). */
export function qualityFromDpi(dpi: number): DesignQuality {
  if (!Number.isFinite(dpi) || dpi <= 0) return "unknown";
  return Math.round(dpi) >= MIN_PRINT_DPI ? "ok" : "low";
}

/** Short label for an image's DPI badge. */
export function describeDpi(dpi: number | null, quality: DesignQuality): string {
  if (dpi == null || dpi <= 0) return "دقة الطباعة غير معروفة";
  if (quality === "ok") {
    return dpi >= GREAT_PRINT_DPI
      ? `دقة ممتازة (${dpi} نقطة/إنش)`
      : `دقة مناسبة (${dpi} نقطة/إنش)`;
  }
  return `دقة منخفضة (${dpi} نقطة/إنش)`;
}

/**
 * Non-blocking Arabic warning shown when an uploaded image is too small for
 * the printable area. Returns `null` for images that are fine.
 */
export function getLowQualityWarning(options: {
  filename: string;
  /** Accusative side adjective: "الأمامي" / "الخلفي". */
  sideLabel: string;
  dpi: number | null;
  quality: DesignQuality;
}): string | null {
  if (options.quality !== "low") return null;
  const dpi = options.dpi != null ? Math.round(options.dpi) : 0;
  return `الصورة «${options.filename}» على الوجه ${options.sideLabel} بدقة منخفضة للطباعة (${dpi} نقطة/إنش). يُفضّل رفع نسخة أوضح أو تصغير حجم الصورة على القطعة للحصول على طباعة أكثر حدة.`;
}

export const QUALITY_GENERAL_NOTE =
  "تنبيه جودة الطباعة لا يمنع إتمام الطلب، لكن قد تظهر المناطق ذات الدقة المنخفضة أقل حدة عند الطباعة.";
