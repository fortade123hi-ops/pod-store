import type {
  DesignQuality,
  StudioFontId,
  StudioSide,
} from "@/lib/studio/types";

/** Fixed logical size of the design canvas (garment mockup). */
export const STAGE_WIDTH = 600;
export const STAGE_HEIGHT = 720;

/** Low-res mockup preview export: 0.5× → 300×360 JPEG. */
export const PREVIEW_PIXEL_RATIO = 0.5;
export const PREVIEW_MIME_TYPE = "image/jpeg" as const;
export const PREVIEW_JPEG_QUALITY = 0.82;
export const PREVIEW_WIDTH = Math.round(STAGE_WIDTH * PREVIEW_PIXEL_RATIO);
export const PREVIEW_HEIGHT = Math.round(STAGE_HEIGHT * PREVIEW_PIXEL_RATIO);

/** Storage buckets + limits mirrored from `supabase/migrations/0004_storage.sql`. */
export const DESIGN_PREVIEWS_BUCKET = "design-previews" as const;
export const DESIGN_ASSETS_BUCKET = "design-assets" as const;
export const MAX_ORIGINAL_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_PREVIEW_FILE_BYTES = 2 * 1024 * 1024; // 2 MB

export const ACCEPTED_IMAGE_MIME_TYPES = ["image/png", "image/jpeg"] as const;
export const ACCEPTED_IMAGE_ACCEPT = "image/png,image/jpeg,.png,.jpg,.jpeg";

/** Print quality thresholds. Below `MIN_PRINT_DPI` we warn (never block). */
export const MIN_PRINT_DPI = 150;
export const GREAT_PRINT_DPI = 300;

export const MAX_TEXT_LENGTH = 300;
export const MIN_TEXT_FONT_SIZE = 12;
export const MAX_TEXT_FONT_SIZE = 240;
export const DEFAULT_TEXT = "نصك هنا";
export const DEFAULT_TEXT_FONT_SIZE = 52;

/** Preset ink colours offered for text layers (a free colour picker is also available). */
export const TEXT_COLOR_SWATCHES = [
  { hex: "#FFFFFF", name: "أبيض" },
  { hex: "#0A0A0A", name: "أسود" },
  { hex: "#059669", name: "أخضر زمردي" },
  { hex: "#DC2626", name: "أحمر" },
  { hex: "#D97706", name: "برتقالي" },
  { hex: "#2563EB", name: "أزرق" },
  { hex: "#FACC15", name: "أصفر" },
  { hex: "#EC4899", name: "وردي" },
] as const;

export const STUDIO_FONTS: readonly { id: StudioFontId; label: string }[] = [
  { id: "cairo", label: "كايرو" },
  { id: "tahoma", label: "تهوما" },
  { id: "serif", label: "نسخي" },
];

export const SIDE_LABELS: Record<StudioSide, string> = {
  front: "الأمام",
  back: "الخلف",
};

export const SIDE_ADJECTIVES: Record<StudioSide, string> = {
  front: "الأمامي",
  back: "الخلفي",
};

export const QUALITY_LABELS: Record<DesignQuality, string> = {
  ok: "جودة مناسبة للطباعة",
  low: "دقة منخفضة",
  unknown: "غير محسومة",
};
