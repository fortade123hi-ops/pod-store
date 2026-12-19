import type { ApparelSize, GarmentType } from "@/lib/catalog/types";
import type { Json } from "@/types/database";

/** Shared, serialisable shape for every line in the cart. */
type CartItemBase = {
  /** Unique per purchasable unit (variant, or variant + design). */
  key: string;
  slug: string;
  productId: string;
  variantId: string;
  title: string;
  garmentType: GarmentType;
  colorName: string;
  colorHex: string;
  size: ApparelSize;
  /** Unit price in USD cents at the time the item was added. */
  unitPriceCents: number;
  quantity: number;
  /** Upper bound for quantity (stock); quantity is clamped to this. */
  maxQuantity: number;
};

export type ReadyMadeCartItem = CartItemBase & {
  kind: "ready_made";
  imageUrl: string | null;
};

/** One entry of the `files` manifest expected by `place_order` for custom items. */
export type CustomCartFile = {
  role: "preview" | "original";
  side: "front" | "back";
  bucket: "design-previews" | "design-assets";
  path: string;
  mime_type: string;
  width_px?: number;
  height_px?: number;
  file_size_bytes?: number;
};

/**
 * Custom studio items (filled in by the Design Studio milestone). The shape
 * carries everything `place_order` needs so checkout can treat both kinds
 * uniformly.
 */
export type CustomCartItem = CartItemBase & {
  kind: "custom";
  designId: string;
  previewUrl: string | null;
  /** Layers/placements snapshot forwarded to `place_order`. */
  designSnapshot: Json;
  files: CustomCartFile[];
};

export type CartItem = ReadyMadeCartItem | CustomCartItem;
