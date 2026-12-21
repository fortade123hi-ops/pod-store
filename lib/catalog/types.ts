import type { Enums } from "@/types/database";

export type ProductKind = Enums<"product_kind">;
export type GarmentType = Enums<"garment_type">;
export type ApparelSize = Enums<"apparel_size">;

export type CatalogCategory = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
};

export type CatalogColor = {
  id: string;
  name: string;
  /** "#RRGGBB" */
  hexCode: string;
  /** Public URL of a per-colour mockup, when the admin uploaded one. */
  imageUrl: string | null;
};

export type CatalogVariant = {
  id: string;
  colorId: string;
  size: ApparelSize;
  /** Price actually charged for this variant, in USD cents. */
  priceCents: number;
  stockQuantity: number;
};

export type CatalogImage = {
  id: string;
  url: string;
  alt: string | null;
};

export type CatalogProduct = {
  id: string;
  slug: string;
  kind: ProductKind;
  garmentType: GarmentType;
  category: { id: string; slug: string; name: string } | null;
  title: string;
  description: string | null;
  /** Base price in USD cents. */
  basePriceCents: number;
  compareAtPriceCents: number | null;
  tags: string[];
  isFeatured: boolean;
  images: CatalogImage[];
  /** Active colours that have at least one active variant, in display order. */
  colors: CatalogColor[];
  /** Active variants (only for colours present in `colors`), in display order. */
  variants: CatalogVariant[];
};

export type StoreSettings = {
  /** Raw `store_settings.syp_exchange_rate` (SYP per 1 USD). */
  sypExchangeRate: number;
  shippingFeeCents: number;
  freeShippingThresholdCents: number | null;
  codEnabled: boolean;
  shamCashEnabled: boolean;
  shamCashDepositPercent: number;
  shamCashAccountNumber: string | null;
  shamCashAccountName: string | null;
  shamCashInstructions: string | null;
  whatsappNumber: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
};

export type CatalogData = {
  products: CatalogProduct[];
  categories: CatalogCategory[];
  settings: StoreSettings | null;
};

export type LoadFailureReason = "unconfigured" | "error";

export type LoadResult<T> =
  | { ok: true; data: T }
  | { ok: false; reason: LoadFailureReason };
