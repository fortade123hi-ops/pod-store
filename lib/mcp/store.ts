import "server-only";

import { recordMcpAudit } from "@/lib/admin/audit";
import {
  LOW_STOCK_THRESHOLD,
  getAdminOrderDetail,
  getAdminProductDetail,
  getAdminSettings,
  listAdminCategories,
  listAdminLowStockVariants,
  listAdminOrders,
  listAdminProducts,
  type AdminOrderListItem,
  type AdminProductListItem,
  type AdminSettings,
} from "@/lib/admin/queries";
import { PRODUCT_IMAGE_UPLOAD } from "@/lib/admin/validation";
import {
  GARMENT_TYPE_LABELS,
  PRODUCT_KIND_LABELS,
} from "@/lib/catalog/constants";
import { productImageUrl } from "@/lib/catalog/images";
import type { ApparelSize, GarmentType, ProductKind } from "@/lib/catalog/types";
import { normalizeHex } from "@/lib/color";
import { normalizePhone } from "@/lib/format";
import {
  centsToUsd,
  decodeBase64Image,
  emptyToNull,
  normalizeTags,
  productImageExtension,
  requireUuid,
  revalidateAdminPaths,
  revalidateCatalog,
  type ProductImageMime,
} from "@/lib/mcp/helpers";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatUsdCents,
  formatUsdCentsOrNone,
  notifyStoreChange,
} from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";
import type { Enums, Tables, TablesInsert, TablesUpdate } from "@/types/database";

/* ------------------------------------------------------------------ */
/* Explicit column lists (avoid `select("*")` payload bloat)          */
/* ------------------------------------------------------------------ */

const PRODUCT_COLUMNS =
  "id, slug, kind, garment_type, category_id, title, description, base_price, compare_at_price, print_file_path, tags, is_featured, is_active, created_at, updated_at";
const PRODUCT_COLOR_COLUMNS =
  "id, product_id, name, hex_code, image_path, sort_order, is_active, created_at";
const PRODUCT_VARIANT_COLUMNS =
  "id, product_id, color_id, size, sku, price_override, stock_quantity, is_active, created_at, updated_at";
const PRODUCT_IMAGE_COLUMNS =
  "id, product_id, storage_path, alt, sort_order, created_at";
const ORDER_COLUMNS =
  "id, order_number, user_id, status, payment_method, payment_status, currency, subtotal, shipping_fee, discount_total, total, deposit_amount, remaining_amount, payment_reference, deposit_verified_at, tracking_number, customer_name, customer_phone, city, address_line, notes, admin_notes, created_at, updated_at";
const CONTACT_MESSAGE_COLUMNS =
  "id, name, email, phone, subject, message, status, created_at";
const STORE_SETTINGS_COLUMNS =
  "id, store_name, currency, syp_exchange_rate, shipping_fee, free_shipping_threshold, cod_enabled, sham_cash_enabled, sham_cash_deposit_percent, sham_cash_account_number, sham_cash_account_name, sham_cash_instructions, whatsapp_number, contact_email, contact_phone, updated_at";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

type DbError = { code?: string | null; message?: string | null };

function logDbError(context: string, error: DbError): void {
  console.error(
    `[mcp] ${context}: ${error.code ?? "?"} ${error.message ?? ""}`,
  );
}

function fail(context: string, error: DbError, friendly?: string): never {
  logDbError(context, error);
  throw new Error(friendly ?? "Database operation failed. Please try again.");
}

/** Wrap admin query helpers (they throw a generic Arabic error on failure). */
async function safeLoad<T>(context: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    console.error(
      `[mcp] ${context}:`,
      error instanceof Error ? error.message : error,
    );
    throw new Error(`Failed to load ${context} from the database.`);
  }
}

function clampLimit(value: number | undefined, fallback: number, max: number): number {
  if (value === undefined || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CONTACT_STATUS_LABELS: Record<Enums<"contact_status">, string> = {
  new: "جديدة",
  read: "مقروءة",
  archived: "مؤرشفة",
};

type AdminSupabase = ReturnType<typeof createAdminClient>;

/** Load a product's title for Telegram change notifications. */
async function loadProductTitle(
  supabase: AdminSupabase,
  productId: string,
): Promise<string> {
  const { data } = await supabase
    .from("products")
    .select("title")
    .eq("id", productId)
    .maybeSingle();
  return data?.title ?? "منتج";
}

/* ------------------------------------------------------------------ */
/* Serializers                                                         */
/* ------------------------------------------------------------------ */

export function mapProductRow(row: Tables<"products">) {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    kind: row.kind,
    garment_type: row.garment_type,
    category_id: row.category_id,
    description: row.description,
    base_price_cents: row.base_price,
    base_price_usd: centsToUsd(row.base_price),
    compare_at_price_cents: row.compare_at_price,
    compare_at_price_usd: centsToUsd(row.compare_at_price),
    print_file_path: row.print_file_path,
    tags: row.tags,
    is_featured: row.is_featured,
    is_active: row.is_active,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapProductSummary(row: AdminProductListItem) {
  return {
    ...mapProductRow(row),
    category_name: row.category_name,
    colors_count: row.colors_count,
    active_colors_count: row.active_colors_count,
    variants_count: row.variants_count,
    active_variants_count: row.active_variants_count,
    total_stock: row.total_stock,
    low_stock_count: row.low_stock_count,
    images_count: row.images_count,
    cover_image_url: productImageUrl(row.cover_image_path),
  };
}

function mapColorRow(row: Tables<"product_colors">) {
  return {
    id: row.id,
    product_id: row.product_id,
    name: row.name,
    hex_code: row.hex_code,
    image_path: row.image_path,
    image_url: productImageUrl(row.image_path),
    sort_order: row.sort_order,
    is_active: row.is_active,
    created_at: row.created_at,
  };
}

function mapVariantRow(
  row: Tables<"product_variants">,
  color: Tables<"product_colors"> | null | undefined,
  basePriceCents: number | null,
) {
  const effective =
    row.price_override ?? basePriceCents ?? null;
  return {
    id: row.id,
    product_id: row.product_id,
    color_id: row.color_id,
    color_name: color?.name ?? null,
    color_hex: color?.hex_code ?? null,
    size: row.size,
    sku: row.sku,
    price_override_cents: row.price_override,
    price_override_usd: centsToUsd(row.price_override),
    effective_price_cents: effective,
    effective_price_usd: centsToUsd(effective),
    stock_quantity: row.stock_quantity,
    is_active: row.is_active,
    is_low_stock:
      row.is_active && row.stock_quantity <= LOW_STOCK_THRESHOLD,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapOrderRow(row: Tables<"orders">) {
  return {
    id: row.id,
    order_number: row.order_number,
    status: row.status,
    status_label_ar: ORDER_STATUS_LABELS[row.status],
    payment_status: row.payment_status,
    payment_status_label_ar: PAYMENT_STATUS_LABELS[row.payment_status],
    payment_method: row.payment_method,
    payment_method_label_ar:
      PAYMENT_METHOD_LABELS[row.payment_method] ?? row.payment_method,
    currency: row.currency,
    subtotal_cents: row.subtotal,
    subtotal_usd: centsToUsd(row.subtotal),
    shipping_fee_cents: row.shipping_fee,
    shipping_fee_usd: centsToUsd(row.shipping_fee),
    discount_total_cents: row.discount_total,
    discount_total_usd: centsToUsd(row.discount_total),
    total_cents: row.total,
    total_usd: centsToUsd(row.total),
    deposit_amount_cents: row.deposit_amount,
    deposit_amount_usd: centsToUsd(row.deposit_amount),
    remaining_amount_cents: row.remaining_amount,
    remaining_amount_usd: centsToUsd(row.remaining_amount),
    payment_reference: row.payment_reference,
    deposit_verified_at: row.deposit_verified_at,
    deposit_verified: Boolean(row.deposit_verified_at),
    tracking_number: row.tracking_number,
    customer_name: row.customer_name,
    customer_phone: row.customer_phone,
    city: row.city,
    address_line: row.address_line,
    notes: row.notes,
    admin_notes: row.admin_notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function mapOrderSummary(row: AdminOrderListItem) {
  return {
    ...mapOrderRow(row),
    items_count: row.items_count,
  };
}

function mapSettings(row: AdminSettings) {
  return {
    store_name: row.store_name,
    currency: row.currency,
    syp_exchange_rate: Number(row.syp_exchange_rate),
    shipping_fee_cents: row.shipping_fee,
    shipping_fee_usd: centsToUsd(row.shipping_fee),
    free_shipping_threshold_cents: row.free_shipping_threshold,
    free_shipping_threshold_usd: centsToUsd(row.free_shipping_threshold),
    cod_enabled: row.cod_enabled,
    sham_cash_enabled: row.sham_cash_enabled,
    sham_cash_deposit_percent: row.sham_cash_deposit_percent,
    sham_cash_account_number: row.sham_cash_account_number,
    sham_cash_account_name: row.sham_cash_account_name,
    sham_cash_instructions: row.sham_cash_instructions,
    whatsapp_number: row.whatsapp_number,
    contact_email: row.contact_email,
    contact_phone: row.contact_phone,
    updated_at: row.updated_at,
  };
}

function mapContactMessageRow(row: Tables<"contact_messages">) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    phone: row.phone,
    subject: row.subject,
    message: row.message,
    status: row.status,
    created_at: row.created_at,
  };
}

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

export async function getStoreOverview() {
  const supabase = createAdminClient();
  const [products, orders, lowStock, settings, messagesRes] =
    await Promise.all([
      safeLoad("products", listAdminProducts),
      safeLoad("orders", () => listAdminOrders({ limit: 5 })),
      safeLoad("low stock variants", () => listAdminLowStockVariants(10)),
      safeLoad("store settings", getAdminSettings),
      supabase.from("contact_messages").select("status"),
    ]);

  if (messagesRes.error) fail("contact message counts", messagesRes.error);
  const messageCounts: Record<Enums<"contact_status">, number> = {
    new: 0,
    read: 0,
    archived: 0,
  };
  for (const row of messagesRes.data ?? []) {
    if (row.status in messageCounts) messageCounts[row.status] += 1;
  }

  const activeProducts = products.filter((product) => product.is_active);
  const totalActiveStock = activeProducts.reduce(
    (sum, product) => sum + product.total_stock,
    0,
  );
  const lowStockCount = activeProducts.reduce(
    (sum, product) => sum + product.low_stock_count,
    0,
  );

  return {
    store: settings ? mapSettings(settings) : null,
    products: {
      total: products.length,
      active: activeProducts.length,
      inactive: products.length - activeProducts.length,
      featured: products.filter((product) => product.is_featured).length,
      total_active_stock: totalActiveStock,
      low_stock_variants_count: lowStockCount,
      low_stock_variants: lowStock.map((variant) => ({
        variant_id: variant.id,
        product_id: variant.product_id,
        product_title: variant.product_title,
        product_is_active: variant.product_is_active,
        color_name: variant.color_name,
        color_hex: variant.color_hex,
        size: variant.size,
        stock_quantity: variant.stock_quantity,
      })),
    },
    orders: {
      total_orders: orders.totalOrders,
      counts_by_status: orders.counts,
      pending_orders: orders.counts.pending,
      recent_orders: orders.orders.map(mapOrderSummary),
    },
    contact_messages: {
      total: messagesRes.data?.length ?? 0,
      counts_by_status: messageCounts,
    },
    generated_at: new Date().toISOString(),
  };
}

/* ------------------------------------------------------------------ */
/* Products (reads)                                                    */
/* ------------------------------------------------------------------ */

export type ListProductsInput = {
  search?: string;
  is_active?: boolean;
  is_featured?: boolean;
  kind?: ProductKind;
  garment_type?: GarmentType;
  category_id?: string;
  limit?: number;
};

export async function listProducts(input: ListProductsInput) {
  const rows = await safeLoad("products", listAdminProducts);
  const needle = input.search?.trim().toLowerCase() ?? "";
  const filtered = rows.filter((row) => {
    if (input.is_active !== undefined && row.is_active !== input.is_active) {
      return false;
    }
    if (
      input.is_featured !== undefined &&
      row.is_featured !== input.is_featured
    ) {
      return false;
    }
    if (input.kind && row.kind !== input.kind) return false;
    if (input.garment_type && row.garment_type !== input.garment_type) {
      return false;
    }
    if (input.category_id && row.category_id !== input.category_id) {
      return false;
    }
    if (needle) {
      const haystack = [
        row.title,
        row.slug,
        row.description ?? "",
        ...row.tags,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });

  const limit = clampLimit(input.limit, 50, 200);
  const page = filtered.slice(0, limit);
  return {
    total: filtered.length,
    count: page.length,
    limit,
    products: page.map(mapProductSummary),
  };
}

export async function getProduct(input: { product_id?: string; slug?: string }) {
  const supabase = createAdminClient();
  let productId: string;

  if (input.product_id) {
    productId = requireUuid(input.product_id, "product_id");
  } else if (input.slug?.trim()) {
    const slug = input.slug.trim();
    const { data, error } = await supabase
      .from("products")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();
    if (error) fail("find product by slug", error);
    if (!data) throw new Error(`Product not found for slug "${slug}".`);
    productId = data.id;
  } else {
    throw new Error("Provide either product_id or slug.");
  }

  const detail = await safeLoad("product details", () =>
    getAdminProductDetail(productId),
  );
  if (!detail) throw new Error(`Product not found (id: ${productId}).`);

  const { product, colors, variants, images, categories } = detail;
  const colorById = new Map(colors.map((color) => [color.id, color]));

  return {
    product: mapProductRow(product),
    colors: colors.map(mapColorRow),
    variants: variants.map((variant) =>
      mapVariantRow(
        variant,
        colorById.get(variant.color_id),
        product.base_price,
      ),
    ),
    images: images.map((image) => ({
      id: image.id,
      product_id: image.product_id,
      storage_path: image.storage_path,
      url: productImageUrl(image.storage_path),
      alt: image.alt,
      sort_order: image.sort_order,
      created_at: image.created_at,
    })),
    categories: categories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
    })),
  };
}

export async function listCategories() {
  const categories = await safeLoad("categories", listAdminCategories);
  return { categories };
}

/* ------------------------------------------------------------------ */
/* Orders (reads)                                                      */
/* ------------------------------------------------------------------ */

export type ListOrdersInput = {
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  search?: string;
  limit?: number;
};

export async function listOrders(input: ListOrdersInput) {
  const result = await safeLoad("orders", () =>
    listAdminOrders({
      status: input.status ?? null,
      search: input.search ?? null,
    }),
  );

  let orders = result.orders;
  if (input.payment_status) {
    orders = orders.filter(
      (order) => order.payment_status === input.payment_status,
    );
  }

  const limit = clampLimit(input.limit, 20, 100);
  const page = orders.slice(0, limit);

  return {
    total_orders: result.totalOrders,
    counts_by_status: result.counts,
    matched: orders.length,
    count: page.length,
    limit,
    note: "counts_by_status covers all orders; matching is limited to the 200 newest orders before filtering.",
    orders: page.map(mapOrderSummary),
  };
}

export async function getOrder(input: {
  order_id?: string;
  order_number?: string;
}) {
  const supabase = createAdminClient();
  let orderId: string;

  if (input.order_id) {
    orderId = requireUuid(input.order_id, "order_id");
  } else if (input.order_number?.trim()) {
    const orderNumber = input.order_number.trim();
    const { data, error } = await supabase
      .from("orders")
      .select("id")
      .eq("order_number", orderNumber)
      .maybeSingle();
    if (error) fail("find order by number", error);
    if (!data) {
      throw new Error(`Order not found for order_number "${orderNumber}".`);
    }
    orderId = data.id;
  } else {
    throw new Error("Provide either order_id or order_number.");
  }

  const detail = await safeLoad("order details", () =>
    getAdminOrderDetail(orderId),
  );
  if (!detail) throw new Error(`Order not found (id: ${orderId}).`);

  const items = detail.items.map((item) => ({
    id: item.id,
    kind: item.kind,
    product_id: item.product_id,
    variant_id: item.variant_id,
    design_id: item.design_id,
    product_title: item.product_title,
    garment_type: item.garment_type,
    color_name: item.color_name,
    color_hex: item.color_hex,
    size: item.size,
    quantity: item.quantity,
    unit_price_cents: item.unit_price,
    unit_price_usd: centsToUsd(item.unit_price),
    line_total_cents: item.line_total,
    line_total_usd: centsToUsd(item.line_total),
    print_file_path: item.print_file_path,
    print_file_url: item.print_file_signed_url,
    print_file_download_url: item.print_file_download_url,
    design_snapshot: item.design_snapshot,
    files: item.files.map((file) => ({
      id: file.id,
      file_role: file.file_role,
      side: file.side,
      storage_bucket: file.storage_bucket,
      storage_path: file.storage_path,
      mime_type: file.mime_type,
      width_px: file.width_px,
      height_px: file.height_px,
      file_size_bytes: file.file_size_bytes,
      signed_url: file.signed_url,
      download_url: file.download_url,
      created_at: file.created_at,
    })),
  }));

  return {
    order: mapOrderRow(detail),
    items_count: items.length,
    items,
    note: "File URLs are signed and expire after 1 hour.",
  };
}

/* ------------------------------------------------------------------ */
/* Store settings + contact messages (reads)                           */
/* ------------------------------------------------------------------ */

export async function getSettings() {
  const settings = await safeLoad("store settings", getAdminSettings);
  if (!settings) throw new Error("Store settings row not found.");
  return { settings: mapSettings(settings) };
}

export async function listContactMessages(input: {
  status?: Enums<"contact_status">;
  limit?: number;
}) {
  const supabase = createAdminClient();
  const limit = clampLimit(input.limit, 20, 100);

  let query = supabase
    .from("contact_messages")
    .select(CONTACT_MESSAGE_COLUMNS)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (input.status) query = query.eq("status", input.status);

  const [listRes, countsRes] = await Promise.all([
    query,
    supabase.from("contact_messages").select("status"),
  ]);
  if (listRes.error) fail("contact messages", listRes.error);
  if (countsRes.error) fail("contact message counts", countsRes.error);

  const counts: Record<Enums<"contact_status">, number> = {
    new: 0,
    read: 0,
    archived: 0,
  };
  for (const row of countsRes.data ?? []) {
    if (row.status in counts) counts[row.status] += 1;
  }

  const messages = (listRes.data ?? []).map(mapContactMessageRow);
  return {
    counts_by_status: counts,
    total: countsRes.data?.length ?? 0,
    count: messages.length,
    messages,
  };
}

/* ------------------------------------------------------------------ */
/* Products (writes)                                                   */
/* ------------------------------------------------------------------ */

export type CreateProductInput = {
  title: string;
  slug: string;
  kind: ProductKind;
  garment_type: GarmentType;
  category_id?: string | null;
  description?: string | null;
  base_price_cents: number;
  compare_at_price_cents?: number | null;
  print_file_path?: string | null;
  tags?: string[];
  is_featured?: boolean;
  is_active?: boolean;
};

export async function createProduct(input: CreateProductInput) {
  const supabase = createAdminClient();
  const payload: TablesInsert<"products"> = {
    title: input.title.trim(),
    slug: input.slug.trim(),
    kind: input.kind,
    garment_type: input.garment_type,
    category_id: input.category_id ?? null,
    description: emptyToNull(input.description),
    base_price: input.base_price_cents,
    compare_at_price: input.compare_at_price_cents ?? null,
    print_file_path: emptyToNull(input.print_file_path),
    tags: normalizeTags(input.tags ?? []),
    is_featured: input.is_featured ?? false,
    is_active: input.is_active ?? true,
  };

  const { data, error } = await supabase
    .from("products")
    .insert(payload)
    .select(PRODUCT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `A product with slug "${payload.slug}" already exists. Choose a different slug.`,
      );
    }
    if (error.code === "23503") {
      throw new Error("Category not found: category_id does not exist.");
    }
    if (error.code === "23514") {
      throw new Error(
        "Invalid product data (check the slug format, prices and field limits).",
      );
    }
    fail("create product", error, "Failed to create the product. Please try again.");
  }
  if (!data) throw new Error("Failed to create the product. Please try again.");

  recordMcpAudit({
    action: "mcp.product.create",
    entityType: "product",
    entityId: data.id,
    summary: `إضافة منتج «${data.title}» (${data.slug})`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "➕",
      title: "تمت إضافة منتج جديد",
      source: "mcp",
      details: [
        { label: "المنتج", value: data.title },
        { label: "الرابط", value: data.slug },
        { label: "السعر", value: formatUsdCents(data.base_price) },
        { label: "الحالة", value: data.is_active ? "نشط" : "غير نشط" },
      ],
    }),
  );

  revalidateCatalog(data.id);
  return {
    product: mapProductRow(data),
    message:
      "Product created. Add colours (add_product_color), variants (add_variant) and images (add_product_image) to make it purchasable.",
  };
}

export type UpdateProductInput = {
  product_id: string;
  title?: string;
  slug?: string;
  kind?: ProductKind;
  garment_type?: GarmentType;
  category_id?: string | null;
  description?: string | null;
  base_price_cents?: number;
  compare_at_price_cents?: number | null;
  print_file_path?: string | null;
  tags?: string[];
  is_featured?: boolean;
  is_active?: boolean;
};

export async function updateProduct(input: UpdateProductInput) {
  const productId = requireUuid(input.product_id, "product_id");
  const patch: TablesUpdate<"products"> = {};

  if (input.title !== undefined) patch.title = input.title.trim();
  if (input.slug !== undefined) patch.slug = input.slug.trim();
  if (input.kind !== undefined) patch.kind = input.kind;
  if (input.garment_type !== undefined) {
    patch.garment_type = input.garment_type;
  }
  if (input.category_id !== undefined) {
    patch.category_id = input.category_id;
  }
  if (input.description !== undefined) {
    patch.description = emptyToNull(input.description);
  }
  if (input.base_price_cents !== undefined) {
    patch.base_price = input.base_price_cents;
  }
  if (input.compare_at_price_cents !== undefined) {
    patch.compare_at_price = input.compare_at_price_cents;
  }
  if (input.print_file_path !== undefined) {
    patch.print_file_path = emptyToNull(input.print_file_path);
  }
  if (input.tags !== undefined) patch.tags = normalizeTags(input.tags);
  if (input.is_featured !== undefined) patch.is_featured = input.is_featured;
  if (input.is_active !== undefined) patch.is_active = input.is_active;

  if (Object.keys(patch).length === 0) {
    throw new Error("No fields to update. Provide at least one product field.");
  }

  const supabase = createAdminClient();
  const { data: existingRows } = await supabase
    .from("products")
    .select(PRODUCT_COLUMNS)
    .eq("id", productId)
    .maybeSingle();
  const before = existingRows ?? null;

  const { data, error } = await supabase
    .from("products")
    .update(patch)
    .eq("id", productId)
    .select(PRODUCT_COLUMNS);

  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `Another product already uses the slug "${patch.slug ?? ""}". Choose a different slug.`,
      );
    }
    if (error.code === "23503") {
      throw new Error("Category not found: category_id does not exist.");
    }
    if (error.code === "23514") {
      throw new Error(
        "Invalid product data (check the slug format, prices and field limits).",
      );
    }
    fail("update product", error, "Failed to update the product. Please try again.");
  }

  const updated = data?.[0];
  if (!updated) {
    throw new Error(`Product not found (id: ${productId}).`);
  }

  const productChanges: string[] = [];
  if (before) {
    if (before.title !== updated.title) {
      productChanges.push(`• الاسم: ${before.title} → ${updated.title}`);
    }
    if (before.slug !== updated.slug) {
      productChanges.push(`• الرابط: ${before.slug} → ${updated.slug}`);
    }
    if (before.kind !== updated.kind) {
      productChanges.push(
        `• النوع: ${PRODUCT_KIND_LABELS[before.kind]} → ${PRODUCT_KIND_LABELS[updated.kind]}`,
      );
    }
    if (before.garment_type !== updated.garment_type) {
      productChanges.push(
        `• القطعة: ${GARMENT_TYPE_LABELS[before.garment_type]} → ${GARMENT_TYPE_LABELS[updated.garment_type]}`,
      );
    }
    if ((before.category_id ?? null) !== (updated.category_id ?? null)) {
      productChanges.push("• التصنيف: تم التحديث");
    }
    if ((before.description ?? null) !== (updated.description ?? null)) {
      productChanges.push("• الوصف: تم التحديث");
    }
    if (before.base_price !== updated.base_price) {
      productChanges.push(
        `• السعر: ${formatUsdCents(before.base_price)} → ${formatUsdCents(updated.base_price)}`,
      );
    }
    if (
      (before.compare_at_price ?? null) !==
      (updated.compare_at_price ?? null)
    ) {
      productChanges.push(
        `• السعر قبل الخصم: ${formatUsdCentsOrNone(before.compare_at_price)} → ${formatUsdCentsOrNone(updated.compare_at_price)}`,
      );
    }
    if (
      (before.print_file_path ?? null) !== (updated.print_file_path ?? null)
    ) {
      productChanges.push("• ملف الطباعة: تم التحديث");
    }
    const beforeTags = before.tags ?? [];
    const updatedTags = updated.tags ?? [];
    if (
      beforeTags.length !== updatedTags.length ||
      beforeTags.some((tag, index) => tag !== updatedTags[index])
    ) {
      productChanges.push(
        `• الوسوم: ${beforeTags.join("، ") || "—"} → ${updatedTags.join("، ") || "—"}`,
      );
    }
    if (before.is_active !== updated.is_active) {
      productChanges.push(
        `• الحالة: ${before.is_active ? "نشط" : "غير نشط"} → ${updated.is_active ? "نشط" : "غير نشط"}`,
      );
    }
    if (before.is_featured !== updated.is_featured) {
      productChanges.push(
        `• مميز: ${before.is_featured ? "نعم" : "لا"} → ${updated.is_featured ? "نعم" : "لا"}`,
      );
    }
  }
  if (productChanges.length === 0) {
    productChanges.push("• تم حفظ بيانات المنتج (بدون تغييرات).");
  }
  recordMcpAudit({
    action: "mcp.product.update",
    entityType: "product",
    entityId: productId,
    summary: `تعديل المنتج «${updated.title}»: ${productChanges.join(" ")}`,
  });
  runAfterResponse(() =>
    notifyStoreChange({
      icon: "✏️",
      title: "تم تعديل منتج",
      source: "mcp",
      details: [
        { label: "المنتج", value: updated.title },
        { label: "السعر", value: formatUsdCents(updated.base_price) },
        {
          label: "الحالة",
          value: updated.is_active ? "نشط" : "غير نشط",
        },
      ],
      lines: productChanges,
    }),
  );

  revalidateCatalog(productId);
  return { product: mapProductRow(updated), message: "Product updated." };
}

export type AddProductColorInput = {
  product_id: string;
  name: string;
  hex_code: string;
  image_path?: string | null;
  sort_order?: number;
  is_active?: boolean;
};

export async function addProductColor(input: AddProductColorInput) {
  const productId = requireUuid(input.product_id, "product_id");
  const hex = normalizeHex(input.hex_code);
  if (!hex) {
    throw new Error(
      "Invalid hex_code. Use a 3- or 6-digit hex colour such as #059669.",
    );
  }
  const name = input.name.trim();
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("product_colors")
    .insert({
      product_id: productId,
      name,
      hex_code: hex,
      image_path: emptyToNull(input.image_path),
      sort_order: input.sort_order ?? 0,
      is_active: input.is_active ?? true,
    })
    .select(PRODUCT_COLOR_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error(
        `A colour named "${name}" already exists for this product.`,
      );
    }
    if (error.code === "23503") {
      throw new Error("Product not found: product_id does not exist.");
    }
    if (error.code === "23514") {
      throw new Error("Invalid colour data.");
    }
    fail("add product colour", error, "Failed to add the product colour. Please try again.");
  }
  if (!data) throw new Error("Failed to add the product colour. Please try again.");

  const productTitle = await loadProductTitle(supabase, productId);
  recordMcpAudit({
    action: "mcp.product_color.save",
    entityType: "product_color",
    entityId: data.id,
    summary: `إضافة لون «${data.name}» (${data.hex_code}) للمنتج «${productTitle}»`,
  });
  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🎨",
      title: "تمت إضافة لون لمنتج",
      source: "mcp",
      details: [
        { label: "المنتج", value: productTitle },
        { label: "اللون", value: `${data.name} (${data.hex_code})` },
        { label: "الحالة", value: data.is_active ? "نشط" : "غير نشط" },
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    color: mapColorRow(data),
    message:
      "Colour added. Use add_variant to add sizes and stock for this colour.",
  };
}

export type AddVariantInput = {
  product_id: string;
  color_id: string;
  size: ApparelSize;
  stock_quantity: number;
  price_override_cents?: number | null;
  sku?: string | null;
  is_active?: boolean;
};

export async function addVariant(input: AddVariantInput) {
  const productId = requireUuid(input.product_id, "product_id");
  const colorId = requireUuid(input.color_id, "color_id");
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("product_variants")
    .insert({
      product_id: productId,
      color_id: colorId,
      size: input.size,
      stock_quantity: input.stock_quantity,
      price_override: input.price_override_cents ?? null,
      sku: emptyToNull(input.sku),
      is_active: input.is_active ?? true,
    })
    .select(PRODUCT_VARIANT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      if ((error.message ?? "").toLowerCase().includes("sku")) {
        throw new Error("SKU is already in use by another variant.");
      }
      throw new Error(
        "A variant with this colour and size already exists for this product.",
      );
    }
    if (error.code === "23503") {
      throw new Error(
        "Colour not found for this product (color_id must belong to product_id).",
      );
    }
    if (error.code === "23514") {
      throw new Error("Invalid variant values.");
    }
    fail("add variant", error, "Failed to add the variant. Please try again.");
  }
  if (!data) throw new Error("Failed to add the variant. Please try again.");

  const [colorRes, productRes] = await Promise.all([
    supabase
      .from("product_colors")
      .select(PRODUCT_COLOR_COLUMNS)
      .eq("id", colorId)
      .maybeSingle(),
    supabase
      .from("products")
      .select("title, base_price")
      .eq("id", productId)
      .maybeSingle(),
  ]);

  recordMcpAudit({
    action: "mcp.variant.add",
    entityType: "product_variant",
    entityId: data.id,
    summary: `إضافة متغير (${colorRes.data?.name ?? "لون"} — ${data.size}) بكمية ${data.stock_quantity} للمنتج «${productRes.data?.title ?? "منتج"}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "➕",
      title: "تمت إضافة متغير لمنتج",
      source: "mcp",
      details: [
        { label: "المنتج", value: productRes.data?.title ?? "منتج" },
        { label: "اللون", value: colorRes.data?.name ?? "لون" },
        { label: "المقاس", value: data.size },
        { label: "المخزون", value: String(data.stock_quantity) },
        ...(data.price_override !== null
          ? [
              {
                label: "السعر الخاص",
                value: formatUsdCents(data.price_override),
              },
            ]
          : []),
        { label: "الحالة", value: data.is_active ? "نشط" : "متوقف" },
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    variant: mapVariantRow(
      data,
      colorRes.data,
      productRes.data?.base_price ?? null,
    ),
    message: "Variant added.",
  };
}

export type UpdateVariantInput = {
  variant_id: string;
  stock_quantity?: number;
  price_override_cents?: number | null;
  sku?: string | null;
  is_active?: boolean;
};

export async function updateVariant(input: UpdateVariantInput) {
  const variantId = requireUuid(input.variant_id, "variant_id");
  const supabase = createAdminClient();

  const { data: existing, error: loadError } = await supabase
    .from("product_variants")
    .select(PRODUCT_VARIANT_COLUMNS)
    .eq("id", variantId)
    .maybeSingle();
  if (loadError) fail("load variant", loadError);
  if (!existing) throw new Error(`Variant not found (id: ${variantId}).`);

  const patch: TablesUpdate<"product_variants"> = {};
  if (input.stock_quantity !== undefined) {
    patch.stock_quantity = input.stock_quantity;
  }
  if (input.price_override_cents !== undefined) {
    patch.price_override = input.price_override_cents;
  }
  if (input.sku !== undefined) patch.sku = emptyToNull(input.sku);
  if (input.is_active !== undefined) patch.is_active = input.is_active;

  if (Object.keys(patch).length === 0) {
    throw new Error(
      "No fields to update. Provide stock_quantity, price_override_usd, sku or is_active.",
    );
  }

  const { data, error } = await supabase
    .from("product_variants")
    .update(patch)
    .eq("id", variantId)
    .select(PRODUCT_VARIANT_COLUMNS)
    .single();

  if (error) {
    if (error.code === "23505") {
      throw new Error("SKU is already in use by another variant.");
    }
    if (error.code === "23514") {
      throw new Error("Invalid variant values.");
    }
    fail("update variant", error, "Failed to update the variant. Please try again.");
  }
  if (!data) throw new Error(`Variant not found (id: ${variantId}).`);

  const [colorRes, productRes] = await Promise.all([
    supabase
      .from("product_colors")
      .select(PRODUCT_COLOR_COLUMNS)
      .eq("id", data.color_id)
      .maybeSingle(),
    supabase
      .from("products")
      .select("title, base_price")
      .eq("id", data.product_id)
      .maybeSingle(),
  ]);

  const variantChanges: string[] = [];
  if (existing.stock_quantity !== data.stock_quantity) {
    variantChanges.push(
      `• المخزون: ${existing.stock_quantity} → ${data.stock_quantity}`,
    );
  }
  if ((existing.price_override ?? null) !== (data.price_override ?? null)) {
    variantChanges.push(
      `• السعر الخاص: ${formatUsdCentsOrNone(existing.price_override)} → ${formatUsdCentsOrNone(data.price_override)}`,
    );
  }
  if ((existing.sku ?? null) !== (data.sku ?? null)) {
    variantChanges.push(`• SKU: ${existing.sku ?? "—"} → ${data.sku ?? "—"}`);
  }
  if (existing.is_active !== data.is_active) {
    variantChanges.push(
      `• الحالة: ${existing.is_active ? "نشط" : "متوقف"} → ${data.is_active ? "نشط" : "متوقف"}`,
    );
  }
  recordMcpAudit({
    action: "mcp.variant.update",
    entityType: "product_variant",
    entityId: data.id,
    summary: `تعديل متغير (${colorRes.data?.name ?? "لون"} — ${data.size}) للمنتج «${productRes.data?.title ?? "منتج"}»${
      variantChanges.length > 0
        ? `: ${variantChanges.join(" ")}`
        : " (بدون تغييرات)"
    }`,
  });
  if (variantChanges.length > 0) {
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "📦",
        title: "تم تعديل متغير منتج",
        source: "mcp",
        details: [
          { label: "المنتج", value: productRes.data?.title ?? "منتج" },
          { label: "اللون", value: colorRes.data?.name ?? "لون" },
          { label: "المقاس", value: data.size },
        ],
        lines: variantChanges,
      }),
    );
  }

  revalidateCatalog(data.product_id);
  return {
    variant: mapVariantRow(
      data,
      colorRes.data,
      productRes.data?.base_price ?? null,
    ),
    message: "Variant updated.",
  };
}

export type AddProductImageInput = {
  product_id: string;
  image_base64: string;
  mime_type?: ProductImageMime;
  alt?: string | null;
  sort_order?: number;
};

export async function addProductImage(input: AddProductImageInput) {
  const productId = requireUuid(input.product_id, "product_id");
  const supabase = createAdminClient();

  const { data: product, error: productError } = await supabase
    .from("products")
    .select("id, title")
    .eq("id", productId)
    .maybeSingle();
  if (productError) fail("find product", productError);
  if (!product) throw new Error(`Product not found (id: ${productId}).`);

  const { bytes, mime } = decodeBase64Image(input.image_base64, input.mime_type);
  const objectPath = `products/${productId}/${crypto.randomUUID()}.${productImageExtension(mime)}`;

  const { error: uploadError } = await supabase.storage
    .from(PRODUCT_IMAGE_UPLOAD.bucket)
    .upload(objectPath, bytes, {
      contentType: mime,
      cacheControl: "31536000",
      upsert: false,
    });
  if (uploadError) {
    console.error("[mcp] upload product image failed:", uploadError.message);
    throw new Error("Failed to upload the image to storage. Please try again.");
  }

  const { data: image, error: insertError } = await supabase
    .from("product_images")
    .insert({
      product_id: productId,
      storage_path: objectPath,
      alt: emptyToNull(input.alt),
      sort_order: input.sort_order ?? 0,
    })
    .select(PRODUCT_IMAGE_COLUMNS)
    .single();

  if (insertError || !image) {
    if (insertError) logDbError("insert product image", insertError);
    const { error: cleanupError } = await supabase.storage
      .from(PRODUCT_IMAGE_UPLOAD.bucket)
      .remove([objectPath]);
    if (cleanupError) {
      console.error(
        "[mcp] cleanup of orphan product image failed:",
        cleanupError.message,
      );
    }
    throw new Error("Failed to save the image record. Please try again.");
  }

  recordMcpAudit({
    action: "mcp.product_image.upload",
    entityType: "product_image",
    entityId: image.id,
    summary: `رفع صورة جديدة للمنتج «${product.title}»${image.alt ? ` — ${image.alt}` : ""}`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🖼",
      title: "تمت إضافة صورة لمنتج",
      source: "mcp",
      details: [
        { label: "المنتج", value: product.title },
        ...(image.alt ? [{ label: "الوصف", value: image.alt }] : []),
      ],
    }),
  );

  revalidateCatalog(productId);
  return {
    image: {
      id: image.id,
      product_id: image.product_id,
      storage_path: image.storage_path,
      url: productImageUrl(image.storage_path),
      alt: image.alt,
      sort_order: image.sort_order,
      created_at: image.created_at,
    },
    message: "Image uploaded and added to the product.",
  };
}

export async function deleteProductImage(input: { image_id: string }) {
  const imageId = requireUuid(input.image_id, "image_id");
  const supabase = createAdminClient();

  const { data: rows, error: loadError } = await supabase
    .from("product_images")
    .select(PRODUCT_IMAGE_COLUMNS)
    .eq("id", imageId);
  if (loadError) fail("load product image", loadError);
  const image = rows?.[0];
  if (!image) throw new Error(`Product image not found (id: ${imageId}).`);

  const { error: deleteError } = await supabase
    .from("product_images")
    .delete()
    .eq("id", imageId);
  if (deleteError) {
    fail(
      "delete product image",
      deleteError,
      "Failed to delete the product image. Please try again.",
    );
  }

  let storageRemoved = false;
  if (image.storage_path.startsWith(`products/${image.product_id}/`)) {
    const { error: removeError } = await supabase.storage
      .from(PRODUCT_IMAGE_UPLOAD.bucket)
      .remove([image.storage_path]);
    if (removeError) {
      console.error(
        "[mcp] remove product image object failed:",
        removeError.message,
      );
    } else {
      storageRemoved = true;
    }
  }

  const productTitle = await loadProductTitle(supabase, image.product_id);
  recordMcpAudit({
    action: "mcp.product_image.delete",
    entityType: "product_image",
    entityId: imageId,
    summary: `حذف صورة من المنتج «${productTitle}»`,
  });
  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🗑",
      title: "تم حذف صورة من منتج",
      source: "mcp",
      details: [{ label: "المنتج", value: productTitle }],
    }),
  );

  revalidateCatalog(image.product_id);
  return {
    deleted_image_id: imageId,
    product_id: image.product_id,
    storage_path: image.storage_path,
    storage_object_removed: storageRemoved,
    message: "Product image deleted.",
  };
}

/* ------------------------------------------------------------------ */
/* Orders (writes)                                                     */
/* ------------------------------------------------------------------ */

export type UpdateOrderInput = {
  order_id?: string;
  order_number?: string;
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  deposit_verified?: boolean;
  admin_notes?: string | null;
  tracking_number?: string | null;
};

export async function updateOrder(input: UpdateOrderInput) {
  const supabase = createAdminClient();
  let order: Tables<"orders"> | null = null;

  if (input.order_id) {
    const orderId = requireUuid(input.order_id, "order_id");
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("id", orderId)
      .maybeSingle();
    if (error) fail("load order", error);
    order = data;
    if (!order) throw new Error(`Order not found (id: ${orderId}).`);
  } else if (input.order_number?.trim()) {
    const orderNumber = input.order_number.trim();
    const { data, error } = await supabase
      .from("orders")
      .select(ORDER_COLUMNS)
      .eq("order_number", orderNumber)
      .maybeSingle();
    if (error) fail("load order", error);
    order = data;
    if (!order) {
      throw new Error(`Order not found for order_number "${orderNumber}".`);
    }
  } else {
    throw new Error("Provide either order_id or order_number.");
  }

  const patch: TablesUpdate<"orders"> = {};
  if (input.status !== undefined) patch.status = input.status;
  if (input.payment_status !== undefined) {
    patch.payment_status = input.payment_status;
  }
  if (input.deposit_verified !== undefined) {
    if (order.payment_method !== "sham_cash") {
      throw new Error(
        "deposit_verified is only valid for orders paid via sham_cash.",
      );
    }
    patch.deposit_verified_at = input.deposit_verified
      ? new Date().toISOString()
      : null;
  }
  if (input.admin_notes !== undefined) {
    patch.admin_notes = emptyToNull(input.admin_notes);
  }
  if (input.tracking_number !== undefined) {
    const trackingNumber = emptyToNull(input.tracking_number);
    if (
      trackingNumber !== null &&
      (trackingNumber.length > 100 ||
        /[\u0000-\u001f\u007f]/.test(trackingNumber))
    ) {
      throw new Error(
        "tracking_number must be at most 100 characters without control characters.",
      );
    }
    patch.tracking_number = trackingNumber;
  }

  if (Object.keys(patch).length === 0) {
    throw new Error(
      "No fields to update. Provide status, payment_status, deposit_verified, tracking_number or admin_notes.",
    );
  }

  const { data: updatedRows, error: updateError } = await supabase
    .from("orders")
    .update(patch)
    .eq("id", order.id)
    .select(ORDER_COLUMNS);
  if (updateError) {
    fail("update order", updateError, "Failed to update the order. Please try again.");
  }
  const updated = updatedRows?.[0];
  if (!updated) throw new Error(`Order not found (id: ${order.id}).`);

  if (
    input.deposit_verified !== undefined &&
    Boolean(order.deposit_verified_at) !== Boolean(updated.deposit_verified_at)
  ) {
    const { error: ledgerError } = await supabase
      .from("payment_transactions")
      .update({ status: input.deposit_verified ? "captured" : "pending" })
      .eq("order_id", order.id)
      .eq("provider", "sham_cash");
    if (ledgerError) {
      logDbError("update deposit ledger", ledgerError);
    }
  }

  const orderChanges: string[] = [];
  if (order.status !== updated.status) {
    orderChanges.push(
      `• الحالة: ${ORDER_STATUS_LABELS[order.status]} → ${ORDER_STATUS_LABELS[updated.status]}`,
    );
  }
  if (order.payment_status !== updated.payment_status) {
    orderChanges.push(
      `• الدفع: ${PAYMENT_STATUS_LABELS[order.payment_status]} → ${PAYMENT_STATUS_LABELS[updated.payment_status]}`,
    );
  }
  if (
    Boolean(order.deposit_verified_at) !== Boolean(updated.deposit_verified_at)
  ) {
    orderChanges.push(
      updated.deposit_verified_at
        ? "• تم تأكيد استلام عربون شام كاش"
        : "• تم إلغاء تأكيد استلام عربون شام كاش",
    );
  }
  if ((order.admin_notes ?? null) !== (updated.admin_notes ?? null)) {
    orderChanges.push("• الملاحظات الداخلية: تم التحديث");
  }
  if ((order.tracking_number ?? null) !== (updated.tracking_number ?? null)) {
    orderChanges.push("• رقم الشحنة/التتبع: تم التحديث");
  }
  recordMcpAudit({
    action: "mcp.order.update",
    entityType: "order",
    entityId: order.id,
    summary: `تحديث الطلب ${updated.order_number}${
      orderChanges.length > 0
        ? `: ${orderChanges.join(" ")}`
        : " (بدون تغييرات)"
    }`,
  });
  if (orderChanges.length > 0) {
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "📦",
        title: "تم تحديث طلب",
        source: "mcp",
        details: [
          { label: "الطلب", value: updated.order_number },
          { label: "العميل", value: updated.customer_name },
        ],
        lines: orderChanges,
      }),
    );
  }

  revalidateAdminPaths([
    "/admin",
    "/admin/orders",
    "/admin/reports",
    `/admin/orders/${order.id}`,
  ]);
  return {
    order: mapOrderRow(updated),
    message: "Order updated.",
  };
}

/* ------------------------------------------------------------------ */
/* Store settings (writes)                                             */
/* ------------------------------------------------------------------ */

export type UpdateSettingsInput = {
  store_name?: string;
  syp_exchange_rate?: number;
  shipping_fee_cents?: number;
  free_shipping_threshold_cents?: number | null;
  cod_enabled?: boolean;
  sham_cash_enabled?: boolean;
  sham_cash_deposit_percent?: number;
  sham_cash_account_number?: string | null;
  sham_cash_account_name?: string | null;
  sham_cash_instructions?: string | null;
  whatsapp_number?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
};

export async function updateSettings(input: UpdateSettingsInput) {
  const existing = await safeLoad("store settings", getAdminSettings);
  if (!existing) throw new Error("Store settings row not found.");

  const next = {
    store_name: existing.store_name,
    syp_exchange_rate: Number(existing.syp_exchange_rate),
    shipping_fee: existing.shipping_fee,
    free_shipping_threshold: existing.free_shipping_threshold,
    cod_enabled: existing.cod_enabled,
    sham_cash_enabled: existing.sham_cash_enabled,
    sham_cash_deposit_percent: existing.sham_cash_deposit_percent,
    sham_cash_account_number: existing.sham_cash_account_number,
    sham_cash_account_name: existing.sham_cash_account_name,
    sham_cash_instructions: existing.sham_cash_instructions,
    whatsapp_number: existing.whatsapp_number,
    contact_email: existing.contact_email,
    contact_phone: existing.contact_phone,
  };

  let changed = 0;

  if (input.store_name !== undefined) {
    const value = input.store_name.trim();
    if (value.length < 1 || value.length > 80) {
      throw new Error("store_name must be between 1 and 80 characters.");
    }
    next.store_name = value;
    changed += 1;
  }

  if (input.syp_exchange_rate !== undefined) {
    const value = input.syp_exchange_rate;
    if (!Number.isFinite(value) || value <= 1 || value > 10_000_000) {
      throw new Error(
        "syp_exchange_rate must be a number greater than 1 and at most 10,000,000.",
      );
    }
    next.syp_exchange_rate = Math.round(value * 100) / 100;
    changed += 1;
  }

  if (input.shipping_fee_cents !== undefined) {
    next.shipping_fee = input.shipping_fee_cents;
    changed += 1;
  }

  if (input.free_shipping_threshold_cents !== undefined) {
    next.free_shipping_threshold = input.free_shipping_threshold_cents;
    changed += 1;
  }

  if (input.cod_enabled !== undefined) {
    next.cod_enabled = input.cod_enabled;
    changed += 1;
  }

  if (input.sham_cash_enabled !== undefined) {
    next.sham_cash_enabled = input.sham_cash_enabled;
    changed += 1;
  }

  if (input.sham_cash_deposit_percent !== undefined) {
    const value = input.sham_cash_deposit_percent;
    if (!Number.isInteger(value) || value < 1 || value > 100) {
      throw new Error(
        "sham_cash_deposit_percent must be an integer between 1 and 100.",
      );
    }
    next.sham_cash_deposit_percent = value;
    changed += 1;
  }

  if (input.sham_cash_account_number !== undefined) {
    const raw = input.sham_cash_account_number?.trim() ?? "";
    if (raw.length > 60) {
      throw new Error("sham_cash_account_number is too long (60 characters max).");
    }
    next.sham_cash_account_number = raw === "" ? null : raw;
    changed += 1;
  }

  if (input.sham_cash_account_name !== undefined) {
    const raw = input.sham_cash_account_name?.trim() ?? "";
    if (raw.length > 100) {
      throw new Error("sham_cash_account_name is too long (100 characters max).");
    }
    next.sham_cash_account_name = raw === "" ? null : raw;
    changed += 1;
  }

  if (input.sham_cash_instructions !== undefined) {
    const raw = input.sham_cash_instructions?.trim() ?? "";
    if (raw.length > 500) {
      throw new Error("sham_cash_instructions is too long (500 characters max).");
    }
    next.sham_cash_instructions = raw === "" ? null : raw;
    changed += 1;
  }

  if (input.whatsapp_number !== undefined) {
    const raw = input.whatsapp_number?.trim() ?? "";
    if (raw === "") {
      next.whatsapp_number = null;
    } else {
      const normalized = normalizePhone(raw).replace(/^\+/, "");
      if (!/^[0-9]{7,15}$/.test(normalized)) {
        throw new Error(
          "Invalid whatsapp_number. Use digits with country code (e.g. 9639xxxxxxxx).",
        );
      }
      next.whatsapp_number = normalized;
    }
    changed += 1;
  }

  if (input.contact_email !== undefined) {
    const raw = input.contact_email?.trim() ?? "";
    if (raw === "") {
      next.contact_email = null;
    } else {
      if (raw.length > 120 || !EMAIL_PATTERN.test(raw)) {
        throw new Error("Invalid contact_email. Provide a valid email address or null.");
      }
      next.contact_email = raw;
    }
    changed += 1;
  }

  if (input.contact_phone !== undefined) {
    const raw = input.contact_phone?.trim() ?? "";
    if (raw.length > 30) {
      throw new Error("contact_phone is too long (30 characters max).");
    }
    next.contact_phone = raw === "" ? null : raw;
    changed += 1;
  }

  if (changed === 0) {
    throw new Error("No settings fields to update.");
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("store_settings")
    .update(next)
    .eq("id", 1)
    .select(STORE_SETTINGS_COLUMNS)
    .single();
  if (error) {
    fail("update store settings", error, "Failed to update store settings. Please try again.");
  }
  if (!data) throw new Error("Store settings row not found.");

  const formatSettingText = (value: string | null): string =>
    value && value.length > 0 ? value : "—";
  const settingsChanges: string[] = [];
  if (existing.store_name !== next.store_name) {
    settingsChanges.push(
      `• اسم المتجر: ${existing.store_name} → ${next.store_name}`,
    );
  }
  if (Number(existing.syp_exchange_rate) !== next.syp_exchange_rate) {
    settingsChanges.push(
      `• سعر الصرف: ${Number(existing.syp_exchange_rate)} → ${next.syp_exchange_rate}`,
    );
  }
  if (existing.shipping_fee !== next.shipping_fee) {
    settingsChanges.push(
      `• رسوم التوصيل: ${formatUsdCents(existing.shipping_fee)} → ${formatUsdCents(next.shipping_fee)}`,
    );
  }
  if (
    (existing.free_shipping_threshold ?? null) !==
    next.free_shipping_threshold
  ) {
    settingsChanges.push(
      `• حد التوصيل المجاني: ${formatUsdCentsOrNone(existing.free_shipping_threshold)} → ${formatUsdCentsOrNone(next.free_shipping_threshold)}`,
    );
  }
  if (existing.cod_enabled !== next.cod_enabled) {
    settingsChanges.push(
      `• الدفع عند الاستلام: ${existing.cod_enabled ? "مفعّل" : "معطّل"} → ${next.cod_enabled ? "مفعّل" : "معطّل"}`,
    );
  }
  if (existing.sham_cash_enabled !== next.sham_cash_enabled) {
    settingsChanges.push(
      `• شام كاش: ${existing.sham_cash_enabled ? "مفعّل" : "معطّل"} → ${next.sham_cash_enabled ? "مفعّل" : "معطّل"}`,
    );
  }
  if (
    Number(existing.sham_cash_deposit_percent) !==
    next.sham_cash_deposit_percent
  ) {
    settingsChanges.push(
      `• نسبة عربون شام كاش: ${existing.sham_cash_deposit_percent}% → ${next.sham_cash_deposit_percent}%`,
    );
  }
  if (
    (existing.sham_cash_account_number ?? null) !==
    next.sham_cash_account_number
  ) {
    settingsChanges.push(
      `• حساب شام كاش: ${formatSettingText(existing.sham_cash_account_number)} → ${formatSettingText(next.sham_cash_account_number)}`,
    );
  }
  if (
    (existing.sham_cash_account_name ?? null) !== next.sham_cash_account_name
  ) {
    settingsChanges.push(
      `• اسم مستلم شام كاش: ${formatSettingText(existing.sham_cash_account_name)} → ${formatSettingText(next.sham_cash_account_name)}`,
    );
  }
  if (
    (existing.sham_cash_instructions ?? null) !==
    next.sham_cash_instructions
  ) {
    settingsChanges.push("• تعليمات شام كاش: تم تحديثها");
  }
  if ((existing.whatsapp_number ?? null) !== next.whatsapp_number) {
    settingsChanges.push(
      `• واتساب: ${formatSettingText(existing.whatsapp_number)} → ${formatSettingText(next.whatsapp_number)}`,
    );
  }
  if ((existing.contact_email ?? null) !== next.contact_email) {
    settingsChanges.push(
      `• البريد الإلكتروني: ${formatSettingText(existing.contact_email)} → ${formatSettingText(next.contact_email)}`,
    );
  }
  if ((existing.contact_phone ?? null) !== next.contact_phone) {
    settingsChanges.push(
      `• رقم التواصل: ${formatSettingText(existing.contact_phone)} → ${formatSettingText(next.contact_phone)}`,
    );
  }
  recordMcpAudit({
    action: "mcp.settings.update",
    entityType: "store_settings",
    entityId: "1",
    summary:
      settingsChanges.length > 0
        ? `تحديث إعدادات المتجر: ${settingsChanges.join(" ")}`
        : "حفظ إعدادات المتجر (بدون تغييرات)",
  });
  if (settingsChanges.length > 0) {
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "⚙️",
        title: "تم تحديث إعدادات المتجر",
        source: "mcp",
        lines: settingsChanges,
      }),
    );
  }

  revalidateCatalog();
  revalidateAdminPaths(["/admin/settings"]);
  return {
    settings: mapSettings(data),
    message: "Store settings updated.",
  };
}

/* ------------------------------------------------------------------ */
/* Contact messages (writes)                                           */
/* ------------------------------------------------------------------ */

export async function updateContactMessage(input: {
  message_id: string;
  status: Enums<"contact_status">;
}) {
  const messageId = requireUuid(input.message_id, "message_id");
  const supabase = createAdminClient();

  const { data: existingRows, error: loadError } = await supabase
    .from("contact_messages")
    .select("status")
    .eq("id", messageId)
    .maybeSingle();
  if (loadError) fail("load contact message", loadError);
  if (!existingRows) {
    throw new Error(`Contact message not found (id: ${messageId}).`);
  }
  const previousStatus = existingRows.status;

  const { data, error } = await supabase
    .from("contact_messages")
    .update({ status: input.status })
    .eq("id", messageId)
    .select(CONTACT_MESSAGE_COLUMNS);
  if (error) {
    fail(
      "update contact message",
      error,
      "Failed to update the contact message. Please try again.",
    );
  }
  const message = data?.[0];
  if (!message) {
    throw new Error(`Contact message not found (id: ${messageId}).`);
  }

  recordMcpAudit({
    action: "mcp.contact_message.update",
    entityType: "contact_message",
    entityId: message.id,
    summary: `تحديث حالة رسالة تواصل من «${message.name}»: ${CONTACT_STATUS_LABELS[previousStatus]} → ${CONTACT_STATUS_LABELS[message.status]}`,
  });
  if (previousStatus !== message.status) {
    runAfterResponse(() =>
      notifyStoreChange({
        icon: "✉️",
        title: "تم تحديث حالة رسالة تواصل",
        source: "mcp",
        details: [
          { label: "المرسل", value: message.name },
          ...(message.subject ? [{ label: "الموضوع", value: message.subject }] : []),
        ],
        lines: [
          `• الحالة: ${CONTACT_STATUS_LABELS[previousStatus]} → ${CONTACT_STATUS_LABELS[message.status]}`,
        ],
      }),
    );
  }

  revalidateAdminPaths(["/admin"]);
  return {
    contact_message: mapContactMessageRow(message),
    message: "Contact message status updated.",
  };
}
