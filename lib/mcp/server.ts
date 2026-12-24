import "server-only";

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import {
  GARMENT_TYPE_VALUES,
  PRODUCT_IMAGE_UPLOAD,
  PRODUCT_KIND_VALUES,
  SIZE_ORDER,
  SLUG_PATTERN,
  VARIANT_LIMITS,
} from "@/lib/admin/validation";
import { usdToCents } from "@/lib/mcp/helpers";
import {
  addProductColor,
  addProductImage,
  addVariant,
  createProduct,
  deleteProductImage,
  getOrder,
  getProduct,
  getSettings,
  getStoreOverview,
  listCategories,
  listContactMessages,
  listOrders,
  listProducts,
  updateContactMessage,
  updateOrder,
  updateProduct,
  updateSettings,
  updateVariant,
} from "@/lib/mcp/store";
import {
  ORDER_STATUSES,
  PAYMENT_STATUSES,
} from "@/lib/orders/labels";
import {
  getTelegramBotInfo,
  getTelegramConfig,
  sendTelegramMessage,
} from "@/lib/telegram/client";
import {
  checkStoreHealth,
  sendStoreReportToTelegram,
} from "@/lib/telegram/report";

/* ------------------------------------------------------------------ */
/* Tool result helpers                                                 */
/* ------------------------------------------------------------------ */

type ToolResult = {
  content: { type: "text"; text: string }[];
  isError?: boolean;
};

function ok(data: unknown): ToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

function describeError(error: unknown): string {
  if (error instanceof z.ZodError) {
    return error.issues
      .map(
        (issue) =>
          `${issue.path.join(".") || "input"}: ${issue.message}`,
      )
      .join("; ");
  }
  return error instanceof Error ? error.message : String(error);
}

/** Run a tool body and turn thrown errors into readable MCP tool errors. */
async function run(action: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return ok(await action());
  } catch (error) {
    const message = describeError(error);
    console.error(`[mcp] tool error: ${message}`);
    return {
      content: [{ type: "text", text: `Error: ${message}` }],
      isError: true,
    };
  }
}

/* ------------------------------------------------------------------ */
/* Shared schemas                                                      */
/* ------------------------------------------------------------------ */

const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const WRITE = {
  readOnlyHint: false,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const DESTRUCTIVE = {
  readOnlyHint: false,
  destructiveHint: true,
  idempotentHint: true,
  openWorldHint: false,
} as const;

const MAX_USD = 9_999_999.99;

const usdAmount = (label: string) =>
  z
    .number()
    .refine(
      (value) => Number.isFinite(value) && usdToCents(value) !== null,
      `${label} must be a USD amount between 0 and 9,999,999.99 with at most 2 decimal places.`,
    );

function toCents(value: number, label: string): number {
  const cents = usdToCents(value);
  if (cents === null) {
    throw new Error(
      `Invalid ${label}: must be a USD amount between 0 and ${MAX_USD} with at most 2 decimal places.`,
    );
  }
  return cents;
}

function optionalCents(
  value: number | null | undefined,
  label: string,
): number | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  return toCents(value, label);
}

/** For non-nullable optional money fields (undefined stays undefined). */
function centsOrUndefined(
  value: number | undefined,
  label: string,
): number | undefined {
  return value === undefined ? undefined : toCents(value, label);
}

const productIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .describe("Product UUID (from list_products).");

const titleSchema = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .describe("Product title (2-120 characters).");

const slugSchema = z
  .string()
  .trim()
  .min(1)
  .max(80)
  .regex(
    SLUG_PATTERN,
    "slug must use lowercase English letters, digits and single hyphens (e.g. classic-tshirt).",
  )
  .describe("URL slug: lowercase English letters, digits and hyphens only.");

const kindSchema = z
  .enum(PRODUCT_KIND_VALUES)
  .describe("ready_made (ready to wear) or blank (designable blank).");

const garmentTypeSchema = z
  .enum(GARMENT_TYPE_VALUES)
  .describe(
    "Garment type: tshirt, hoodie, sweatshirt, longsleeve, tote or cap.",
  );

const categoryIdSchema = z
  .string()
  .trim()
  .max(64)
  .describe("Category UUID (from list_categories), or null to clear.");

const descriptionSchema = z
  .string()
  .trim()
  .max(2000)
  .describe("Product description (max 2000 characters).");

const printFilePathSchema = z
  .string()
  .trim()
  .max(300)
  .describe("Optional print file path in the print-files bucket.");

const tagsSchema = z
  .array(z.string().trim().min(1).max(40))
  .max(12)
  .describe("Up to 12 tags, each at most 40 characters.");

const sizeSchema = z
  .enum(SIZE_ORDER)
  .describe("Apparel size: S, M, L, XL, XXL or XXXL.");

const stockSchema = z
  .number()
  .int()
  .min(0)
  .max(VARIANT_LIMITS.stockMax)
  .describe(`Stock quantity (integer 0-${VARIANT_LIMITS.stockMax}).`);

const skuSchema = z
  .string()
  .trim()
  .max(VARIANT_LIMITS.skuMaxLength)
  .describe("Optional unique SKU (max 64 characters), or null to clear.");

const sortOrderSchema = z
  .number()
  .int()
  .min(0)
  .max(9999)
  .describe("Display order (integer 0-9999, lower comes first).");

const contactStatusSchema = z
  .enum(["new", "read", "archived"])
  .describe("Contact message status: new, read or archived.");

const orderStatusSchema = z
  .enum(ORDER_STATUSES)
  .describe(
    "Order status: pending, confirmed, in_production, ready, shipped, delivered or cancelled.",
  );

const paymentStatusSchema = z
  .enum(PAYMENT_STATUSES)
  .describe("Payment status: unpaid, paid, refunded or failed.");

/* ------------------------------------------------------------------ */
/* Server factory                                                      */
/* ------------------------------------------------------------------ */

const INSTRUCTIONS = [
  "Management tools for the Stylek (ستايلك) print-on-demand store.",
  "Money: tool inputs use USD decimal amounts (e.g. 15.5); tool outputs include both *_usd and integer *_cents.",
  "Product workflow: create_product -> add_product_color -> add_variant (sizes + stock) -> add_product_image.",
  "Read tools are safe to call freely; write tools change the live storefront immediately.",
  "Telegram tools: send_telegram_report sends the owner a formatted site report (health, orders, stock, messages); send_telegram_message sends a custom message to the owner's configured chat; get_store_health checks the storefront and database only.",
].join(" ");

/**
 * Build a fresh MCP server instance with every store tool registered.
 * The HTTP endpoint is stateless and creates one instance per request.
 */
export function createMcpServer(): McpServer {
  const server = new McpServer(
    { name: "stylek-store", version: "1.1.0" },
    {
      capabilities: { tools: {} },
      instructions: INSTRUCTIONS,
    },
  );

  /* ---------------------------------------------------------------- */
  /* Overview                                                          */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "get_store_overview",
    {
      title: "Store overview",
      description:
        "High-level snapshot of the store: settings summary, product counts, total active stock, low-stock variants, order counts by status, the 5 newest orders and contact message counts. Start here to understand the current state.",
      annotations: READ_ONLY,
    },
    async () => run(() => getStoreOverview()),
  );

  /* ---------------------------------------------------------------- */
  /* Products                                                          */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "list_products",
    {
      title: "List products",
      description:
        "List products (active and inactive) with stock, colour, variant and image counts plus the cover image URL. Supports free-text search and filters.",
      inputSchema: {
        search: z
          .string()
          .trim()
          .max(100)
          .optional()
          .describe("Case-insensitive search in title, slug, description and tags."),
        is_active: z
          .boolean()
          .optional()
          .describe("Filter by storefront visibility (true = visible)."),
        is_featured: z
          .boolean()
          .optional()
          .describe("Filter by featured flag."),
        kind: kindSchema.optional(),
        garment_type: garmentTypeSchema.optional(),
        category_id: categoryIdSchema.optional(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(200)
          .optional()
          .describe("Maximum products to return (default 50, max 200)."),
      },
      annotations: READ_ONLY,
    },
    async (input) => run(() => listProducts(input)),
  );

  server.registerTool(
    "get_product",
    {
      title: "Get product details",
      description:
        "Get one product with its colours, variants (sizes, stock, effective price), images and category list. Provide either product_id or slug.",
      inputSchema: {
        product_id: productIdSchema.optional(),
        slug: z
          .string()
          .trim()
          .min(1)
          .max(80)
          .optional()
          .describe("Product slug (alternative to product_id)."),
      },
      annotations: READ_ONLY,
    },
    async (input) => run(() => getProduct(input)),
  );

  server.registerTool(
    "list_categories",
    {
      title: "List categories",
      description:
        "List product categories (id, name, slug) available for category_id.",
      annotations: READ_ONLY,
    },
    async () => run(() => listCategories()),
  );

  server.registerTool(
    "create_product",
    {
      title: "Create product",
      description:
        "Create a new product. It starts without colours or variants; after creating it, add at least one colour (add_product_color), variants with stock (add_variant) and images (add_product_image) before activating it for sale.",
      inputSchema: {
        title: titleSchema,
        slug: slugSchema,
        kind: kindSchema,
        garment_type: garmentTypeSchema,
        category_id: categoryIdSchema.nullable().optional(),
        description: descriptionSchema.optional(),
        base_price_usd: usdAmount("base_price_usd").describe(
          "Base price in USD (e.g. 15 or 15.5).",
        ),
        compare_at_price_usd: usdAmount("compare_at_price_usd")
          .nullable()
          .optional()
          .describe("Optional 'was' price in USD for showing a discount, or null."),
        print_file_path: printFilePathSchema.nullable().optional(),
        tags: tagsSchema.optional(),
        is_featured: z.boolean().optional().describe("Show in featured sections."),
        is_active: z
          .boolean()
          .optional()
          .describe("Storefront visibility (default true)."),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        createProduct({
          title: input.title,
          slug: input.slug,
          kind: input.kind,
          garment_type: input.garment_type,
          category_id: input.category_id ?? null,
          description: input.description ?? null,
          base_price_cents: toCents(input.base_price_usd, "base_price_usd"),
          compare_at_price_cents:
            optionalCents(input.compare_at_price_usd, "compare_at_price_usd") ??
            null,
          print_file_path: input.print_file_path ?? null,
          tags: input.tags ?? [],
          is_featured: input.is_featured,
          is_active: input.is_active,
        }),
      ),
  );

  server.registerTool(
    "update_product",
    {
      title: "Update product",
      description:
        "Update any product fields (title, slug, kind, garment type, category, description, base price, compare-at price, print file path, tags, featured/active flags). Only the fields you pass are changed; pass null to clear optional fields.",
      inputSchema: {
        product_id: productIdSchema,
        title: titleSchema.optional(),
        slug: slugSchema.optional(),
        kind: kindSchema.optional(),
        garment_type: garmentTypeSchema.optional(),
        category_id: categoryIdSchema.nullable().optional(),
        description: descriptionSchema.nullable().optional(),
        base_price_usd: usdAmount("base_price_usd").optional(),
        compare_at_price_usd: usdAmount("compare_at_price_usd")
          .nullable()
          .optional(),
        print_file_path: printFilePathSchema.nullable().optional(),
        tags: tagsSchema.optional(),
        is_featured: z.boolean().optional(),
        is_active: z.boolean().optional(),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        updateProduct({
          product_id: input.product_id,
          title: input.title,
          slug: input.slug,
          kind: input.kind,
          garment_type: input.garment_type,
          category_id: input.category_id,
          description: input.description,
          base_price_cents: centsOrUndefined(
            input.base_price_usd,
            "base_price_usd",
          ),
          compare_at_price_cents: optionalCents(
            input.compare_at_price_usd,
            "compare_at_price_usd",
          ),
          print_file_path: input.print_file_path,
          tags: input.tags,
          is_featured: input.is_featured,
          is_active: input.is_active,
        }),
      ),
  );

  server.registerTool(
    "add_product_color",
    {
      title: "Add product colour",
      description:
        "Add a colour option to a product. Variants (sizes/stock) are attached to a colour, so add a colour before adding variants.",
      inputSchema: {
        product_id: productIdSchema,
        name: z
          .string()
          .trim()
          .min(1)
          .max(40)
          .describe("Colour name shown to customers (e.g. أسود, أبيض)."),
        hex_code: z
          .string()
          .trim()
          .min(1)
          .max(20)
          .describe("Hex colour such as #059669 or #fff."),
        image_path: z
          .string()
          .trim()
          .max(300)
          .nullable()
          .optional()
          .describe("Optional storage path for a colour-specific image."),
        sort_order: sortOrderSchema.optional(),
        is_active: z.boolean().optional(),
      },
      annotations: WRITE,
    },
    async (input) => run(() => addProductColor(input)),
  );

  server.registerTool(
    "add_variant",
    {
      title: "Add variant",
      description:
        "Add a size variant (colour + size + stock) to a product. Optionally set a price override for this variant.",
      inputSchema: {
        product_id: productIdSchema,
        color_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .describe("Colour UUID belonging to the product (from get_product)."),
        size: sizeSchema,
        stock_quantity: stockSchema,
        price_override_usd: usdAmount("price_override_usd")
          .nullable()
          .optional()
          .describe(
            "Optional per-variant price in USD (overrides the product base price), or null to use the base price.",
          ),
        sku: skuSchema.nullable().optional(),
        is_active: z.boolean().optional(),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        addVariant({
          product_id: input.product_id,
          color_id: input.color_id,
          size: input.size,
          stock_quantity: input.stock_quantity,
          price_override_cents: optionalCents(
            input.price_override_usd,
            "price_override_usd",
          ),
          sku: input.sku,
          is_active: input.is_active,
        }),
      ),
  );

  server.registerTool(
    "update_variant",
    {
      title: "Update variant (stock, price, SKU, availability)",
      description:
        "Update a variant's stock quantity, per-variant price override, SKU or active flag. Only the fields you pass are changed; pass null to clear price_override_usd or sku.",
      inputSchema: {
        variant_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .describe("Variant UUID (from get_product)."),
        stock_quantity: stockSchema.optional(),
        price_override_usd: usdAmount("price_override_usd")
          .nullable()
          .optional()
          .describe(
            "Per-variant price in USD, or null to fall back to the product base price.",
          ),
        sku: skuSchema.nullable().optional(),
        is_active: z.boolean().optional(),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        updateVariant({
          variant_id: input.variant_id,
          stock_quantity: input.stock_quantity,
          price_override_cents: optionalCents(
            input.price_override_usd,
            "price_override_usd",
          ),
          sku: input.sku,
          is_active: input.is_active,
        }),
      ),
  );

  server.registerTool(
    "add_product_image",
    {
      title: "Add product image",
      description:
        "Upload a product image from base64 data (PNG, JPEG, WebP or AVIF, max 4 MB after decoding). Accepts raw base64 or a data:<mime>;base64,... URL; the real image type is verified from the file bytes.",
      inputSchema: {
        product_id: productIdSchema,
        image_base64: z
          .string()
          .min(1)
          .max(6_000_000)
          .describe(
            "Base64-encoded image bytes, or a data:<mime>;base64,<data> URL. Max 4 MB decoded.",
          ),
        mime_type: z
          .enum(PRODUCT_IMAGE_UPLOAD.acceptedTypes)
          .optional()
          .describe(
            "Declared MIME type (image/png, image/jpeg, image/webp, image/avif). Optional when image_base64 is a data URL.",
          ),
        alt: z
          .string()
          .trim()
          .max(160)
          .nullable()
          .optional()
          .describe("Optional alt text (max 160 characters)."),
        sort_order: sortOrderSchema.optional(),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        addProductImage({
          product_id: input.product_id,
          image_base64: input.image_base64,
          mime_type: input.mime_type,
          alt: input.alt,
          sort_order: input.sort_order,
        }),
      ),
  );

  server.registerTool(
    "delete_product_image",
    {
      title: "Delete product image",
      description:
        "Delete a product image record and its stored file. This cannot be undone.",
      inputSchema: {
        image_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .describe("Image UUID (from get_product)."),
      },
      annotations: DESTRUCTIVE,
    },
    async (input) => run(() => deleteProductImage(input)),
  );

  /* ---------------------------------------------------------------- */
  /* Orders                                                            */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "list_orders",
    {
      title: "List orders",
      description:
        "List orders (newest first) with optional status, payment status and free-text filters, plus counts per status across all orders. Search matches order number, customer name, phone, city and address.",
      inputSchema: {
        status: orderStatusSchema.optional(),
        payment_status: paymentStatusSchema.optional(),
        search: z
          .string()
          .trim()
          .max(100)
          .optional()
          .describe("Search in order number, customer name/phone, city and address."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Maximum orders to return (default 20, max 100)."),
      },
      annotations: READ_ONLY,
    },
    async (input) => run(() => listOrders(input)),
  );

  server.registerTool(
    "get_order",
    {
      title: "Get order details",
      description:
        "Get one order with its line items, custom-design files and short-lived signed file URLs. Provide either order_id or order_number.",
      inputSchema: {
        order_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Order UUID."),
        order_number: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Human-readable order number (e.g. ORD-261219-01000)."),
      },
      annotations: READ_ONLY,
    },
    async (input) => run(() => getOrder(input)),
  );

  server.registerTool(
    "update_order",
    {
      title: "Update order",
      description:
        "Change an order's status, payment status, Sham Cash deposit verification, tracking number and/or admin notes. Identify the order by order_id or order_number; only the fields you pass are changed (pass admin_notes: null or '' to clear notes, tracking_number: null or '' to clear tracking; deposit_verified is only valid for sham_cash orders).",
      inputSchema: {
        order_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Order UUID (alternative to order_number)."),
        order_number: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .optional()
          .describe("Order number (alternative to order_id)."),
        status: orderStatusSchema.optional(),
        payment_status: paymentStatusSchema.optional(),
        deposit_verified: z
          .boolean()
          .optional()
          .describe(
            "For sham_cash orders: true marks the deposit as received, false clears it.",
          ),
        admin_notes: z
          .string()
          .trim()
          .max(2000)
          .nullable()
          .optional()
          .describe("Internal admin notes (max 2000 characters)."),
        tracking_number: z
          .string()
          .trim()
          .max(100)
          .refine(
            (value) => !/[\u0000-\u001f\u007f]/.test(value),
            "tracking_number must not contain control characters.",
          )
          .nullable()
          .optional()
          .describe(
            "Optional carrier tracking number (max 100 characters) shown to admins and on verified /track results; pass null or '' to clear.",
          ),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        updateOrder({
          order_id: input.order_id,
          order_number: input.order_number,
          status: input.status,
          payment_status: input.payment_status,
          deposit_verified: input.deposit_verified,
          admin_notes: input.admin_notes,
          tracking_number: input.tracking_number,
        }),
      ),
  );

  /* ---------------------------------------------------------------- */
  /* Store settings                                                    */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "get_settings",
    {
      title: "Get store settings",
      description:
        "Read store settings: store name, currency, SYP exchange rate, shipping fee, free-shipping threshold, cash-on-delivery flag, Sham Cash settings (enabled, deposit percent, account number/name, instructions), WhatsApp number and contact details.",
      annotations: READ_ONLY,
    },
    async () => run(() => getSettings()),
  );

  server.registerTool(
    "update_settings",
    {
      title: "Update store settings",
      description:
        "Update store settings. Only the fields you pass are changed; pass null (or an empty string for whatsapp_number/contact_email/contact_phone/sham_cash_account_number/sham_cash_account_name/sham_cash_instructions) to clear optional fields. Shipping values are USD amounts. Sham Cash orders require the customer to pay sham_cash_deposit_percent of the total upfront via Sham Cash, with the rest due cash on delivery.",
      inputSchema: {
        store_name: z.string().trim().min(1).max(80).optional(),
        syp_exchange_rate: z
          .number()
          .refine(
            (value) =>
              Number.isFinite(value) && value > 1 && value <= 10_000_000,
            "syp_exchange_rate must be greater than 1 and at most 10,000,000.",
          )
          .optional()
          .describe("Syrian pound per 1 USD (e.g. 15000)."),
        shipping_fee_usd: usdAmount("shipping_fee_usd").optional(),
        free_shipping_threshold_usd: usdAmount(
          "free_shipping_threshold_usd",
        )
          .nullable()
          .optional()
          .describe("Order subtotal in USD for free shipping, or null to disable."),
        cod_enabled: z
          .boolean()
          .optional()
          .describe("Whether cash on delivery is offered."),
        sham_cash_enabled: z
          .boolean()
          .optional()
          .describe("Whether Sham Cash (upfront deposit + cash on delivery) is offered."),
        sham_cash_deposit_percent: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Upfront deposit percentage of order total (1-100, default 20)."),
        sham_cash_account_number: z
          .string()
          .trim()
          .max(60)
          .nullable()
          .optional()
          .describe("Sham Cash wallet/account number shown to customers, or null/'' to clear."),
        sham_cash_account_name: z
          .string()
          .trim()
          .max(100)
          .nullable()
          .optional()
          .describe("Sham Cash recipient name shown to customers, or null/'' to clear."),
        sham_cash_instructions: z
          .string()
          .trim()
          .max(500)
          .nullable()
          .optional()
          .describe("Optional transfer instructions shown to customers, or null/'' to use defaults."),
        whatsapp_number: z
          .string()
          .trim()
          .max(30)
          .nullable()
          .optional()
          .describe("WhatsApp number with country code (e.g. 9639xxxxxxxx), or null/'' to clear."),
        contact_email: z
          .string()
          .trim()
          .max(120)
          .nullable()
          .optional(),
        contact_phone: z
          .string()
          .trim()
          .max(30)
          .nullable()
          .optional(),
      },
      annotations: WRITE,
    },
    async (input) =>
      run(() =>
        updateSettings({
          store_name: input.store_name,
          syp_exchange_rate: input.syp_exchange_rate,
          shipping_fee_cents: centsOrUndefined(
            input.shipping_fee_usd,
            "shipping_fee_usd",
          ),
          free_shipping_threshold_cents: optionalCents(
            input.free_shipping_threshold_usd,
            "free_shipping_threshold_usd",
          ),
          cod_enabled: input.cod_enabled,
          sham_cash_enabled: input.sham_cash_enabled,
          sham_cash_deposit_percent: input.sham_cash_deposit_percent,
          sham_cash_account_number: input.sham_cash_account_number,
          sham_cash_account_name: input.sham_cash_account_name,
          sham_cash_instructions: input.sham_cash_instructions,
          whatsapp_number: input.whatsapp_number,
          contact_email: input.contact_email,
          contact_phone: input.contact_phone,
        }),
      ),
  );

  /* ---------------------------------------------------------------- */
  /* Contact messages                                                  */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "list_contact_messages",
    {
      title: "List contact messages",
      description:
        "List messages submitted through the storefront contact form (newest first), with counts per status (new, read, archived).",
      inputSchema: {
        status: contactStatusSchema.optional(),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Maximum messages to return (default 20, max 100)."),
      },
      annotations: READ_ONLY,
    },
    async (input) => run(() => listContactMessages(input)),
  );

  server.registerTool(
    "update_contact_message",
    {
      title: "Update contact message status",
      description:
        "Mark a contact message as new, read or archived.",
      inputSchema: {
        message_id: z
          .string()
          .trim()
          .min(1)
          .max(64)
          .describe("Contact message UUID (from list_contact_messages)."),
        status: contactStatusSchema,
      },
      annotations: WRITE,
    },
    async (input) => run(() => updateContactMessage(input)),
  );

  /* ---------------------------------------------------------------- */
  /* Telegram notifications                                            */
  /* ---------------------------------------------------------------- */

  server.registerTool(
    "get_telegram_status",
    {
      title: "Telegram status",
      description:
        "Check whether the Telegram bot is configured for the store and verify its token with the Telegram API (getMe). Never returns the bot token.",
      annotations: READ_ONLY,
    },
    async () =>
      run(async () => {
        const config = getTelegramConfig();
        if (!config) {
          return {
            configured: false,
            chat_id: null,
            bot: null,
            error:
              "Telegram is not configured. Set TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID in the server environment.",
          };
        }
        const bot = await getTelegramBotInfo();
        return {
          configured: true,
          chat_id: config.chatId,
          bot: bot.ok
            ? {
                id: bot.id,
                username: bot.username,
                first_name: bot.first_name,
              }
            : null,
          token_valid: bot.ok,
          error: bot.ok ? null : bot.error,
        };
      }),
  );

  server.registerTool(
    "get_store_health",
    {
      title: "Store health check",
      description:
        "Check whether the live storefront is working: HTTP status + response time for the home and shop pages plus database connectivity. Returns overall status: ok, degraded or down.",
      inputSchema: {
        site_url: z
          .string()
          .trim()
          .url()
          .max(300)
          .optional()
          .describe(
            "Optional base URL to check (defaults to the store's public site URL).",
          ),
      },
      annotations: { ...READ_ONLY, openWorldHint: true },
    },
    async (input) => run(() => checkStoreHealth(input.site_url)),
  );

  server.registerTool(
    "send_telegram_report",
    {
      title: "Send store report to Telegram",
      description:
        "Build the store report (site health, orders and revenue, pending orders, low stock, new contact messages) and send it as a formatted Telegram message to the owner's configured chat. Use get_store_health if you only want to check the site without sending a message.",
      inputSchema: {
        language: z
          .enum(["ar", "en"])
          .optional()
          .describe("Report language: ar (Arabic, default) or en (English)."),
        site_url: z
          .string()
          .trim()
          .url()
          .max(300)
          .optional()
          .describe(
            "Optional base URL for the health check (defaults to the store's public site URL).",
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (input) =>
      run(async () => {
        const result = await sendStoreReportToTelegram({
          language: input.language ?? "ar",
          siteUrl: input.site_url,
        });
        if (!result.sent.ok) {
          throw new Error(result.sent.error);
        }
        return {
          sent: result.sent,
          message_text: result.text,
          report: result.report,
        };
      }),
  );

  server.registerTool(
    "send_telegram_message",
    {
      title: "Send Telegram message",
      description:
        "Send a custom text message to the owner's configured Telegram chat (TELEGRAM_CHAT_ID). HTML parse mode is enabled by default; use parse_mode 'none' for plain text.",
      inputSchema: {
        text: z
          .string()
          .trim()
          .min(1)
          .max(4096)
          .describe("Message text to send (max 4096 characters)."),
        parse_mode: z
          .enum(["HTML", "none"])
          .optional()
          .describe(
            "HTML (default) interprets <b>, <i>, <code>, <a href> tags; none sends plain text.",
          ),
      },
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (input) =>
      run(async () => {
        const sent = await sendTelegramMessage({
          text: input.text,
          parseMode: input.parse_mode ?? "HTML",
        });
        if (!sent.ok) {
          throw new Error(sent.error);
        }
        return sent;
      }),
  );

  return server;
}
