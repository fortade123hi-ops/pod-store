import type { ApparelSize, GarmentType, ProductKind } from "@/lib/catalog/types";

/** Canonical display order for apparel sizes. */
export const SIZE_ORDER: readonly ApparelSize[] = [
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "XXXL",
];

export const PRODUCT_KIND_LABELS: Record<ProductKind, string> = {
  ready_made: "جاهز للارتداء",
  blank: "قابل للتصميم",
};

export const GARMENT_TYPE_LABELS: Record<GarmentType, string> = {
  tshirt: "تيشيرت",
  hoodie: "هودي",
  sweatshirt: "سويت شيرت",
  longsleeve: "أكمام طويلة",
  tote: "حقيبة قماشية",
  cap: "قبعة",
};

/** Accusative (after "اختر") garment names for accessible labels. */
export const GARMENT_TYPE_CHOICE_LABELS: Record<GarmentType, string> = {
  tshirt: "تيشيرت",
  hoodie: "هودي",
  sweatshirt: "سويت شيرت",
  longsleeve: "قطعة بأكمام طويلة",
  tote: "حقيبة قماشية",
  cap: "قبعة",
};
