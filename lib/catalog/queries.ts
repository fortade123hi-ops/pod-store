import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { SIZE_ORDER } from "@/lib/catalog/constants";
import { productImageUrl } from "@/lib/catalog/images";
import type {
  CatalogCategory,
  CatalogColor,
  CatalogData,
  CatalogImage,
  CatalogProduct,
  CatalogVariant,
  LoadResult,
  StoreSettings,
} from "@/lib/catalog/types";
import { createPublicClient } from "@/lib/supabase/public";

/** Cache tag for every catalog read; revalidate with `revalidateTag("catalog")`. */
export const CATALOG_CACHE_TAG = "catalog";

const sizeIndex = (size: CatalogVariant["size"]) => SIZE_ORDER.indexOf(size);

/**
 * Load the whole active catalog (products + categories + colours + variants +
 * images + store settings) and cache it.
 *
 * Reads use the cookie-less anon client so the result can be prerendered and
 * shared between `/shop` and `/product/[slug]`. Table queries are fetched flat
 * and joined in memory to keep the result fully typed and predictable.
 */
export async function getCatalog(): Promise<LoadResult<CatalogData>> {
  "use cache";
  cacheTag(CATALOG_CACHE_TAG);
  cacheLife("hours");

  const supabase = createPublicClient();
  if (!supabase) return { ok: false, reason: "unconfigured" };

  try {
    const [
      settingsRes,
      categoriesRes,
      productsRes,
      imagesRes,
      colorsRes,
      variantsRes,
    ] = await Promise.all([
      supabase
        .from("store_settings")
        .select(
          "syp_exchange_rate, shipping_fee, free_shipping_threshold, cod_enabled, sham_cash_enabled, sham_cash_deposit_percent, sham_cash_account_number, sham_cash_account_name, sham_cash_instructions, whatsapp_number, contact_email, contact_phone",
        )
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("categories")
        .select("id, slug, name, description, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true })
        .order("name", { ascending: true }),
      supabase
        .from("products")
        .select(
          "id, slug, kind, garment_type, category_id, title, description, base_price, compare_at_price, tags, is_featured, created_at",
        )
        .eq("is_active", true)
        .order("is_featured", { ascending: false })
        .order("created_at", { ascending: true }),
      supabase
        .from("product_images")
        .select("id, product_id, storage_path, alt, sort_order")
        .order("sort_order", { ascending: true }),
      supabase
        .from("product_colors")
        .select("id, product_id, name, hex_code, image_path, sort_order")
        .eq("is_active", true)
        .order("sort_order", { ascending: true }),
      supabase
        .from("product_variants")
        .select(
          "id, product_id, color_id, size, price_override, stock_quantity",
        )
        .eq("is_active", true),
    ]);

    const firstError = [
      settingsRes.error,
      categoriesRes.error,
      productsRes.error,
      imagesRes.error,
      colorsRes.error,
      variantsRes.error,
    ].find(Boolean);

    if (firstError) {
      console.error("[catalog] failed to load catalog:", firstError.message);
      return { ok: false, reason: "error" };
    }

    const settingsRow = settingsRes.data;
    const settings: StoreSettings | null = settingsRow
      ? {
          sypExchangeRate: Number(settingsRow.syp_exchange_rate),
          shippingFeeCents: settingsRow.shipping_fee,
          freeShippingThresholdCents: settingsRow.free_shipping_threshold,
          codEnabled: settingsRow.cod_enabled,
          shamCashEnabled: settingsRow.sham_cash_enabled,
          shamCashDepositPercent: settingsRow.sham_cash_deposit_percent,
          shamCashAccountNumber: settingsRow.sham_cash_account_number,
          shamCashAccountName: settingsRow.sham_cash_account_name,
          shamCashInstructions: settingsRow.sham_cash_instructions,
          whatsappNumber: settingsRow.whatsapp_number,
          contactEmail: settingsRow.contact_email,
          contactPhone: settingsRow.contact_phone,
        }
      : null;

    const categories: CatalogCategory[] = (categoriesRes.data ?? []).map(
      (row) => ({
        id: row.id,
        slug: row.slug,
        name: row.name,
        description: row.description,
      }),
    );
    const categoryById = new Map(categories.map((c) => [c.id, c]));

    const imagesByProduct = new Map<
      string,
      Array<CatalogImage & { sortOrder: number }>
    >();
    for (const row of imagesRes.data ?? []) {
      const url = productImageUrl(row.storage_path);
      if (!url) continue;
      const list = imagesByProduct.get(row.product_id) ?? [];
      list.push({
        id: row.id,
        url,
        alt: row.alt,
        sortOrder: row.sort_order,
      });
      imagesByProduct.set(row.product_id, list);
    }
    for (const list of imagesByProduct.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder);
    }

    const colorsByProduct = new Map<
      string,
      Array<CatalogColor & { sortOrder: number }>
    >();
    for (const row of colorsRes.data ?? []) {
      const list = colorsByProduct.get(row.product_id) ?? [];
      list.push({
        id: row.id,
        name: row.name,
        hexCode: row.hex_code,
        imageUrl: productImageUrl(row.image_path),
        sortOrder: row.sort_order,
      });
      colorsByProduct.set(row.product_id, list);
    }
    for (const list of colorsByProduct.values()) {
      list.sort((a, b) => a.sortOrder - b.sortOrder);
    }

    type RawVariant = Omit<CatalogVariant, "priceCents"> & {
      priceOverride: number | null;
    };
    const variantsByProduct = new Map<string, RawVariant[]>();
    for (const row of variantsRes.data ?? []) {
      const list = variantsByProduct.get(row.product_id) ?? [];
      list.push({
        id: row.id,
        colorId: row.color_id,
        size: row.size,
        priceOverride: row.price_override,
        stockQuantity: row.stock_quantity,
      });
      variantsByProduct.set(row.product_id, list);
    }

    const products: CatalogProduct[] = (productsRes.data ?? []).map((row) => {
      const productColors = (colorsByProduct.get(row.id) ?? [])
        .slice()
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map<CatalogColor>(({ id, name, hexCode, imageUrl }) => ({
          id,
          name,
          hexCode,
          imageUrl,
        }));
      const colorIds = new Set(productColors.map((color) => color.id));

      // Only variants of active colours, with the effective unit price.
      const variants = (variantsByProduct.get(row.id) ?? [])
        .filter((variant) => colorIds.has(variant.colorId))
        .map<CatalogVariant>(({ priceOverride, ...variant }) => ({
          ...variant,
          priceCents: priceOverride ?? row.base_price,
        }))
        .sort((a, b) => sizeIndex(a.size) - sizeIndex(b.size));

      // Hide colours that have no active variant at all.
      const variantColorIds = new Set(variants.map((variant) => variant.colorId));
      const colors = productColors.filter((color) =>
        variantColorIds.has(color.id),
      );

      return {
        id: row.id,
        slug: row.slug,
        kind: row.kind,
        garmentType: row.garment_type,
        category: row.category_id
          ? (categoryById.get(row.category_id) ?? null)
          : null,
        title: row.title,
        description: row.description,
        basePriceCents: row.base_price,
        compareAtPriceCents: row.compare_at_price,
        tags: row.tags ?? [],
        isFeatured: row.is_featured,
        images: (imagesByProduct.get(row.id) ?? [])
          .slice()
          .sort((a, b) => a.sortOrder - b.sortOrder)
          .map<CatalogImage>(({ id, url, alt }) => ({ id, url, alt })),
        colors,
        variants,
      };
    });

    return { ok: true, data: { products, categories, settings } };
  } catch (error) {
    console.error("[catalog] unexpected error:", error);
    return { ok: false, reason: "error" };
  }
}

/** Find one active product by slug using the cached catalog. */
export async function getProductBySlug(
  slug: string,
): Promise<LoadResult<CatalogProduct | null>> {
  const catalog = await getCatalog();
  if (!catalog.ok) return catalog;
  return {
    ok: true,
    data: catalog.data.products.find((product) => product.slug === slug) ?? null,
  };
}
