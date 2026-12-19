import "server-only";

import type { ApparelSize } from "@/lib/catalog/types";
import {
  ORDER_STATUSES,
  type OrderStatus,
} from "@/lib/orders/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/types/database";

/**
 * Privileged admin reads.
 *
 * Every function here uses the service-role client (bypasses RLS). Pages and
 * Server Actions MUST verify the caller with `requireAdminPage()` /
 * `getAdminUser()` before calling into this module.
 */

export const LOW_STOCK_THRESHOLD = 5;
export const SIGNED_URL_TTL_SECONDS = 60 * 60; // 1 hour

/** Private buckets the dashboard is allowed to sign URLs for. */
const SIGNED_URL_BUCKETS = new Set([
  "design-previews",
  "design-assets",
  "print-files",
]);

type AdminSupabase = ReturnType<typeof createAdminClient>;

function fail(context: string, message: string): never {
  console.error(`[admin/queries] ${context}: ${message}`);
  throw new Error("تعذر تحميل البيانات المطلوبة من قاعدة البيانات.");
}

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

export type AdminOrderListItem = Tables<"orders"> & {
  items_count: number;
};

export type AdminOrderListResult = {
  orders: AdminOrderListItem[];
  counts: Record<OrderStatus, number>;
  totalOrders: number;
};

function emptyOrderCounts(): Record<OrderStatus, number> {
  return Object.fromEntries(ORDER_STATUSES.map((status) => [status, 0])) as Record<
    OrderStatus,
    number
  >;
}

/**
 * List orders (newest first) with optional status filter, free-text search and
 * limit, plus per-status counters across all orders (used by the filter tabs).
 */
export async function listAdminOrders(
  options: { status?: OrderStatus | null; search?: string | null; limit?: number } = {},
): Promise<AdminOrderListResult> {
  const supabase = createAdminClient();

  let query = supabase
    .from("orders")
    .select("*")
    .order("created_at", { ascending: false });
  if (options.status) query = query.eq("status", options.status);

  const [ordersRes, allOrdersRes] = await Promise.all([
    query.limit(200),
    supabase.from("orders").select("id, status"),
  ]);

  if (ordersRes.error) fail("list orders", ordersRes.error.message);
  if (allOrdersRes.error) fail("order counts", allOrdersRes.error.message);

  const counts = emptyOrderCounts();
  let totalOrders = 0;
  for (const row of allOrdersRes.data ?? []) {
    totalOrders += 1;
    if (row.status in counts) counts[row.status] += 1;
  }

  const needle = (options.search ?? "").trim().toLowerCase().slice(0, 100);
  let orders: Tables<"orders">[] = ordersRes.data ?? [];
  if (needle) {
    orders = orders.filter((order) =>
      [
        order.order_number,
        order.customer_name,
        order.customer_phone,
        order.city,
        order.address_line,
      ].some((value) => (value ?? "").toLowerCase().includes(needle)),
    );
  }
  if (options.limit != null) orders = orders.slice(0, options.limit);

  const countByOrder = new Map<string, number>();
  if (orders.length > 0) {
    const { data, error } = await supabase
      .from("order_items")
      .select("order_id")
      .in(
        "order_id",
        orders.map((order) => order.id),
      );
    if (error) fail("order item counts", error.message);
    for (const row of data ?? []) {
      countByOrder.set(row.order_id, (countByOrder.get(row.order_id) ?? 0) + 1);
    }
  }

  return {
    orders: orders.map((order) => ({
      ...order,
      items_count: countByOrder.get(order.id) ?? 0,
    })),
    counts,
    totalOrders,
  };
}

export type AdminOrderFile = Tables<"order_item_files"> & {
  /** Short-lived inline URL (used as `<img src>` for previews). */
  signed_url: string | null;
  /** Short-lived URL that forces a file download. */
  download_url: string | null;
};

export type AdminOrderItem = Tables<"order_items"> & {
  files: AdminOrderFile[];
  print_file_signed_url: string | null;
  print_file_download_url: string | null;
};

export type AdminOrderDetail = Tables<"orders"> & {
  items: AdminOrderItem[];
};

function baseName(path: string): string {
  const parts = path.split("/");
  return parts[parts.length - 1] || path;
}

async function createSignedUrlSafe(
  supabase: AdminSupabase,
  bucket: string,
  path: string | null | undefined,
  download?: string | boolean,
): Promise<string | null> {
  if (!path) return null;
  if (!SIGNED_URL_BUCKETS.has(bucket)) {
    console.error(`[admin/queries] refused to sign URL for bucket "${bucket}"`);
    return null;
  }
  try {
    const { data, error } = await supabase.storage
      .from(bucket)
      .createSignedUrl(
        path,
        SIGNED_URL_TTL_SECONDS,
        download === undefined ? undefined : { download },
      );
    if (error || !data?.signedUrl) {
      console.error(
        `[admin/queries] sign ${bucket}/${path}:`,
        error?.message ?? "no signed URL returned",
      );
      return null;
    }
    return data.signedUrl;
  } catch (error) {
    console.error(`[admin/queries] sign ${bucket}/${path} threw:`, error);
    return null;
  }
}

/** Full order detail: items, custom-design file manifest and signed URLs. */
export async function getAdminOrderDetail(
  orderId: string,
): Promise<AdminOrderDetail | null> {
  const id = orderId.trim();
  if (!id) return null;
  const supabase = createAdminClient();

  const { data: order, error } = await supabase
    .from("orders")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) fail("order detail", error.message);
  if (!order) return null;

  const { data: itemRows, error: itemsError } = await supabase
    .from("order_items")
    .select("*")
    .eq("order_id", order.id)
    .order("created_at", { ascending: true });
  if (itemsError) fail("order items", itemsError.message);
  const items = itemRows ?? [];

  let fileRows: Tables<"order_item_files">[] = [];
  if (items.length > 0) {
    const { data, error: filesError } = await supabase
      .from("order_item_files")
      .select("*")
      .in(
        "order_item_id",
        items.map((item) => item.id),
      )
      .order("created_at", { ascending: true });
    if (filesError) fail("order item files", filesError.message);
    fileRows = data ?? [];
  }

  // Sign each distinct bucket/path/mode once, even if referenced multiple times.
  const signedCache = new Map<string, Promise<string | null>>();
  const sign = (
    bucket: string,
    path: string | null | undefined,
    download?: string | boolean,
  ) => {
    if (!path) return Promise.resolve(null);
    const key = `${bucket}/${path}/${
      download === undefined ? "inline" : `dl:${String(download)}`
    }`;
    let pending = signedCache.get(key);
    if (!pending) {
      pending = createSignedUrlSafe(supabase, bucket, path, download);
      signedCache.set(key, pending);
    }
    return pending;
  };

  const filesByItem = new Map<string, AdminOrderFile[]>();
  for (const file of fileRows) {
    const list = filesByItem.get(file.order_item_id) ?? [];
    list.push({ ...file, signed_url: null, download_url: null });
    filesByItem.set(file.order_item_id, list);
  }

  const itemsWithFiles = await Promise.all(
    items.map(async (item) => {
      const files = filesByItem.get(item.id) ?? [];
      const filesWithUrls = await Promise.all(
        files.map(async (file) => {
          const [signedUrl, downloadUrl] = await Promise.all([
            sign(file.storage_bucket, file.storage_path),
            sign(
              file.storage_bucket,
              file.storage_path,
              baseName(file.storage_path),
            ),
          ]);
          return {
            ...file,
            signed_url: signedUrl,
            download_url: downloadUrl,
          };
        }),
      );
      const [printFileSignedUrl, printFileDownloadUrl] = item.print_file_path
        ? await Promise.all([
            sign("print-files", item.print_file_path),
            sign(
              "print-files",
              item.print_file_path,
              baseName(item.print_file_path),
            ),
          ])
        : [null, null];
      return {
        ...item,
        files: filesWithUrls,
        print_file_signed_url: printFileSignedUrl,
        print_file_download_url: printFileDownloadUrl,
      };
    }),
  );

  return { ...order, items: itemsWithFiles };
}

/* ------------------------------------------------------------------ */
/* Products                                                            */
/* ------------------------------------------------------------------ */

export type AdminProductListItem = Tables<"products"> & {
  category_name: string | null;
  colors_count: number;
  active_colors_count: number;
  variants_count: number;
  active_variants_count: number;
  total_stock: number;
  low_stock_count: number;
  images_count: number;
  /** Storage path of the first (lowest sort order) image, used as a thumbnail. */
  cover_image_path: string | null;
};

/** Every product (active or inactive) with inventory/colour/image rollups. */
export async function listAdminProducts(): Promise<AdminProductListItem[]> {
  const supabase = createAdminClient();
  const [productsRes, categoriesRes, colorsRes, variantsRes, imagesRes] =
    await Promise.all([
      supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false }),
      supabase.from("categories").select("id, name"),
      supabase.from("product_colors").select("id, product_id, is_active"),
      supabase
        .from("product_variants")
        .select("id, product_id, is_active, stock_quantity"),
      supabase
        .from("product_images")
        .select("id, product_id, storage_path, sort_order")
        .order("sort_order", { ascending: true })
        .order("created_at", { ascending: true }),
    ]);

  const firstError = [
    productsRes.error,
    categoriesRes.error,
    colorsRes.error,
    variantsRes.error,
    imagesRes.error,
  ].find(Boolean);
  if (firstError) fail("list products", firstError.message);

  const categoryNames = new Map(
    (categoriesRes.data ?? []).map((row) => [row.id, row.name]),
  );

  type Tally = {
    colors: number;
    activeColors: number;
    variants: number;
    activeVariants: number;
    totalStock: number;
    lowStock: number;
    images: number;
    coverImagePath: string | null;
  };
  const tallies = new Map<string, Tally>();
  const tallyFor = (productId: string): Tally => {
    let tally = tallies.get(productId);
    if (!tally) {
      tally = {
        colors: 0,
        activeColors: 0,
        variants: 0,
        activeVariants: 0,
        totalStock: 0,
        lowStock: 0,
        images: 0,
        coverImagePath: null,
      };
      tallies.set(productId, tally);
    }
    return tally;
  };

  for (const row of colorsRes.data ?? []) {
    const tally = tallyFor(row.product_id);
    tally.colors += 1;
    if (row.is_active) tally.activeColors += 1;
  }
  for (const row of variantsRes.data ?? []) {
    const tally = tallyFor(row.product_id);
    tally.variants += 1;
    if (row.is_active) {
      tally.activeVariants += 1;
      tally.totalStock += Math.max(0, row.stock_quantity);
      if (row.stock_quantity <= LOW_STOCK_THRESHOLD) tally.lowStock += 1;
    }
  }
  for (const row of imagesRes.data ?? []) {
    const tally = tallyFor(row.product_id);
    tally.images += 1;
    if (tally.coverImagePath === null) {
      tally.coverImagePath = row.storage_path;
    }
  }

  return (productsRes.data ?? []).map((product) => {
    const tally = tallies.get(product.id);
    return {
      ...product,
      category_name: product.category_id
        ? (categoryNames.get(product.category_id) ?? null)
        : null,
      colors_count: tally?.colors ?? 0,
      active_colors_count: tally?.activeColors ?? 0,
      variants_count: tally?.variants ?? 0,
      active_variants_count: tally?.activeVariants ?? 0,
      total_stock: tally?.totalStock ?? 0,
      low_stock_count: tally?.lowStock ?? 0,
      images_count: tally?.images ?? 0,
      cover_image_path: tally?.coverImagePath ?? null,
    };
  });
}

export type AdminCategoryOption = {
  id: string;
  name: string;
  slug: string;
};

export async function listAdminCategories(): Promise<AdminCategoryOption[]> {
  const { data, error } = await createAdminClient()
    .from("categories")
    .select("id, name, slug")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (error) fail("categories", error.message);
  return data ?? [];
}

export type AdminProductDetail = {
  product: Tables<"products">;
  colors: Tables<"product_colors">[];
  variants: Tables<"product_variants">[];
  images: Tables<"product_images">[];
  categories: AdminCategoryOption[];
};

/** Product row + colours, variants, images and category options for editing. */
export async function getAdminProductDetail(
  productId: string,
): Promise<AdminProductDetail | null> {
  const id = productId.trim();
  if (!id) return null;
  const supabase = createAdminClient();

  const { data: product, error } = await supabase
    .from("products")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) fail("product detail", error.message);
  if (!product) return null;

  const [colorsRes, variantsRes, imagesRes, categories] = await Promise.all([
    supabase
      .from("product_colors")
      .select("*")
      .eq("product_id", product.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    supabase
      .from("product_variants")
      .select("*")
      .eq("product_id", product.id)
      .order("created_at", { ascending: true }),
    supabase
      .from("product_images")
      .select("*")
      .eq("product_id", product.id)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true }),
    listAdminCategories(),
  ]);

  const firstError = [colorsRes.error, variantsRes.error, imagesRes.error].find(
    Boolean,
  );
  if (firstError) fail("product relations", firstError.message);

  return {
    product,
    colors: colorsRes.data ?? [],
    variants: variantsRes.data ?? [],
    images: imagesRes.data ?? [],
    categories,
  };
}

/* ------------------------------------------------------------------ */
/* Low stock / overview helpers                                        */
/* ------------------------------------------------------------------ */

export type AdminLowStockVariant = {
  id: string;
  product_id: string;
  product_title: string;
  product_is_active: boolean;
  color_name: string;
  color_hex: string;
  size: ApparelSize;
  stock_quantity: number;
};

/** Active variants at or below the low-stock threshold (lowest stock first). */
export async function listAdminLowStockVariants(
  limit = 6,
): Promise<AdminLowStockVariant[]> {
  const supabase = createAdminClient();
  const [productsRes, colorsRes, variantsRes] = await Promise.all([
    supabase.from("products").select("id, title, is_active"),
    supabase.from("product_colors").select("id, name, hex_code"),
    supabase
      .from("product_variants")
      .select("id, product_id, color_id, size, stock_quantity, is_active"),
  ]);

  const firstError = [
    productsRes.error,
    colorsRes.error,
    variantsRes.error,
  ].find(Boolean);
  if (firstError) fail("low stock", firstError.message);

  const productById = new Map(
    (productsRes.data ?? []).map((row) => [row.id, row]),
  );
  const colorById = new Map((colorsRes.data ?? []).map((row) => [row.id, row]));

  const result: AdminLowStockVariant[] = [];
  for (const variant of variantsRes.data ?? []) {
    if (!variant.is_active) continue;
    if (variant.stock_quantity > LOW_STOCK_THRESHOLD) continue;
    const product = productById.get(variant.product_id);
    if (!product) continue;
    const color = colorById.get(variant.color_id);
    result.push({
      id: variant.id,
      product_id: variant.product_id,
      product_title: product.title,
      product_is_active: product.is_active,
      color_name: color?.name ?? "—",
      color_hex: color?.hex_code ?? "#A1A1AA",
      size: variant.size,
      stock_quantity: variant.stock_quantity,
    });
  }

  result.sort(
    (a, b) =>
      a.stock_quantity - b.stock_quantity ||
      a.product_title.localeCompare(b.product_title, "ar") ||
      a.size.localeCompare(b.size),
  );
  return result.slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Store settings                                                      */
/* ------------------------------------------------------------------ */

export type AdminSettings = Tables<"store_settings">;

export async function getAdminSettings(): Promise<AdminSettings | null> {
  const { data, error } = await createAdminClient()
    .from("store_settings")
    .select("*")
    .eq("id", 1)
    .maybeSingle();
  if (error) fail("store settings", error.message);
  return data ?? null;
}
