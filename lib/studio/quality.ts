import { GREAT_PRINT_DPI, MIN_PRINT_DPI } from "@/lib/studio/constants";
import type { DesignQuality } from "@/lib/studio/types";

export type PrintArea = {
  /** Printable rectangle in stage units (600Ã—720 space). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Physical size of the printable rectangle in inches. */
  widthIn: number;
  heightIn: number;
};

/**
 * Effective print resolution of an image placed at `placedWidth Ã— placedHeight`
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

/** Classify a DPI value into the DB enum (`ok` â‰¥ 150 DPI, otherwise `low`). */
export function qualityFromDpi(dpi: number): DesignQuality {
  if (!Number.isFinite(dpi) || dpi <= 0) return "unknown";
  return Math.round(dpi) >= MIN_PRINT_DPI ? "ok" : "low";
}

/** Short label for an image's DPI badge. */
export function describeDpi(dpi: number | null, quality: DesignQuality): string {
  if (dpi == null || dpi <= 0) return "Ø¯Ù‚Ø© Ø§Ù„Ø·Ø¨Ø§Ø¹Ø© ØºÙŠØ± Ù…Ø¹Ø±ÙˆÙØ©";
  if (quality === "ok") {
    return dpi >= GREAT_PRINT_DPI
      ? `Ø¯Ù‚Ø© Ù…Ù…ØªØ§Ø²Ø© (${dpi} Ù†Ù‚Ø·Ø©/Ø¥Ù†Ø´)`
      : `Ø¯Ù‚Ø© Ù…Ù†Ø§Ø³Ø¨Ø© (${dpi} Ù†Ù‚Ø·Ø©/Ø¥Ù†Ø´)`;
  }
  return `Ø¯Ù‚Ø© Ù…Ù†Ø®ÙØ¶Ø© (${dpi} Ù†Ù‚Ø·Ø©/Ø¥Ù†Ø´)`;
}

/**
 * Non-blocking Arabic warning shown when an uploaded image is too small for
 * the printable area. Returns `null` for images that are fine.
 */
export function getLowQualityWarning(options: {
  filename: string;
  /** Accusative side adjective: "Ø§Ù„Ø£Ù…Ø§Ù…ÙŠ" / "Ø§Ù„Ø®Ù„ÙÙŠ". */
  sideLabel: string;
  dpi: number | null;
  quality: DesignQuality;
}): string | null {
  if (options.quality !== "low") return null;
  const dpi = options.dpi != null ? Math.round(options.dpi) : 0;
  return `Ø§Ù„ØµÙˆØ±Ø© Â«${options.filename}Â» Ø¹Ù„Ù‰ Ø§Ù„ÙˆØ¬Ù‡ ${options.sideLabel} Ø¨Ø¯Ù‚Ø© Ù…Ù†Ø®ÙØ¶Ø© Ù„Ù„Ø·Ø¨Ø§Ø¹Ø© (${dpi} Ù†Ù‚Ø·Ø©/Ø¥Ù†Ø´). ÙŠÙÙØ¶Ù‘Ù„ Ø±ÙØ¹ Ù†Ø³Ø®Ø© Ø£ÙˆØ¶Ø­ Ø£Ùˆ ØªØµØºÙŠØ± Ø­Ø¬Ù… Ø§Ù„ØµÙˆØ±Ø© Ø¹Ù„Ù‰ Ø§Ù„Ù‚Ø·Ø¹Ø© Ù„Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ Ø·Ø¨Ø§Ø¹Ø© Ø£ÙƒØ«Ø± Ø­Ø¯Ø©.`;
}

export const QUALITY_GENERAL_NOTE =
  "ØªÙ†Ø¨ÙŠÙ‡ Ø¬ÙˆØ¯Ø© Ø§Ù„Ø·Ø¨Ø§Ø¹Ø© Ù„Ø§ ÙŠÙ…Ù†Ø¹ Ø¥ØªÙ…Ø§Ù… Ø§Ù„Ø·Ù„Ø¨ØŒ Ù„ÙƒÙ† Ù‚Ø¯ ØªØ¸Ù‡Ø± Ø§Ù„Ù…Ù†Ø§Ø·Ù‚ Ø°Ø§Øª Ø§Ù„Ø¯Ù‚Ø© Ø§Ù„Ù…Ù†Ø®ÙØ¶Ø© Ø£Ù‚Ù„ Ø­Ø¯Ø© Ø¹Ù†Ø¯ Ø§Ù„Ø·Ø¨Ø§Ø¹Ø©.";
