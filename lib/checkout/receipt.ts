import { getCartLineTotalCents } from "@/lib/cart/totals";
import type { CartItem } from "@/lib/cart/types";
import type { ApparelSize, GarmentType } from "@/lib/catalog/types";
import type { CheckoutCustomer, OrderSummary } from "@/lib/checkout/types";
import {
  ORDER_STATUSES,
  PAYMENT_METHODS,
  PAYMENT_STATUSES,
  type OrderStatus,
  type PaymentMethod,
  type PaymentStatus,
} from "@/lib/orders/labels";

/**
 * Order confirmation receipt.
 *
 * `place_order` only returns the order summary and anonymous buyers cannot
 * read the `orders` table (RLS). After a successful checkout the browser saves
 * a short-lived receipt in `sessionStorage` for the confirmation page — it
 * contains only the data the buyer just submitted plus the server summary,
 * and is never used as a source of truth for prices or stock.
 */

export const RECEIPT_STORAGE_KEY = "stylek:receipt:v1";

/** Receipts older than this are ignored (milliseconds). */
const RECEIPT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type ReceiptItemKind = "ready_made" | "custom";

export type ReceiptItem = {
  kind: ReceiptItemKind;
  slug: string;
  title: string;
  garmentType: GarmentType;
  colorName: string;
  colorHex: string;
  size: ApparelSize;
  quantity: number;
  unitPriceCents: number;
  lineTotalCents: number;
  imageUrl: string | null;
  previewUrl: string | null;
};

export type ReceiptCustomer = {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes: string | null;
};

export type OrderReceipt = {
  version: 1;
  savedAt: number;
  order: OrderSummary;
  customer: ReceiptCustomer;
  items: ReceiptItem[];
};

/** Display snapshot of the cart lines at the moment the order succeeded. */
export function buildReceiptItems(items: CartItem[]): ReceiptItem[] {
  return items.map((item) => ({
    kind: item.kind,
    slug: item.slug,
    title: item.title,
    garmentType: item.garmentType,
    colorName: item.colorName,
    colorHex: item.colorHex,
    size: item.size,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    lineTotalCents: getCartLineTotalCents(item),
    imageUrl: item.kind === "ready_made" ? item.imageUrl : null,
    previewUrl: item.kind === "custom" ? item.previewUrl : null,
  }));
}

export function buildReceiptCustomer(
  customer: CheckoutCustomer,
): ReceiptCustomer {
  return {
    name: customer.name,
    phone: customer.phone,
    city: customer.city,
    address: customer.address,
    notes: customer.notes?.trim() ? customer.notes.trim() : null,
  };
}

/* ------------------------------------------------------------------ */
/* Defensive parsing (sessionStorage can be edited by hand)            */
/* ------------------------------------------------------------------ */

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return isFiniteNumber(value) && value >= 0 && Number.isInteger(value);
}

function optionalString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function parseOrder(value: unknown): OrderSummary | null {
  if (!isRecord(value)) return null;
  const { status, payment_method } = value;
  if (typeof value.id !== "string" || !value.id) return null;
  if (typeof value.order_number !== "string" || !value.order_number) {
    return null;
  }
  if (
    typeof status !== "string" ||
    !(ORDER_STATUSES as readonly string[]).includes(status)
  ) {
    return null;
  }
  if (
    typeof payment_method !== "string" ||
    !(PAYMENT_METHODS as readonly string[]).includes(payment_method)
  ) {
    return null;
  }
  if (typeof value.currency !== "string" || !value.currency) return null;
  if (
    !isNonNegativeInt(value.subtotal) ||
    !isNonNegativeInt(value.shipping_fee) ||
    !isNonNegativeInt(value.total) ||
    !isFiniteNumber(Date.parse(String(value.created_at)))
  ) {
    return null;
  }

  // Newer receipts (Sham Cash) include the payment breakdown. Older COD
  // receipts saved before that deploy fall back to the full total due on
  // delivery, keeping version 1 backward compatible.
  const payment_status =
    typeof value.payment_status === "string" &&
    (PAYMENT_STATUSES as readonly string[]).includes(value.payment_status)
      ? (value.payment_status as PaymentStatus)
      : "unpaid";
  const deposit_amount = isNonNegativeInt(value.deposit_amount)
    ? value.deposit_amount
    : 0;
  const remaining_amount = isNonNegativeInt(value.remaining_amount)
    ? value.remaining_amount
    : Math.max(0, value.total - deposit_amount);
  const deposit_percent =
    isFiniteNumber(value.deposit_percent) &&
    value.deposit_percent >= 0 &&
    value.deposit_percent <= 100
      ? Math.round(value.deposit_percent)
      : 0;

  return {
    id: value.id,
    order_number: value.order_number,
    status: status as OrderStatus,
    payment_method: payment_method as PaymentMethod,
    payment_status,
    currency: value.currency,
    subtotal: value.subtotal,
    shipping_fee: value.shipping_fee,
    total: value.total,
    deposit_amount,
    remaining_amount,
    deposit_percent,
    payment_reference: optionalString(value.payment_reference),
    payment_account_number: optionalString(value.payment_account_number),
    payment_account_name: optionalString(value.payment_account_name),
    payment_instructions: optionalString(value.payment_instructions),
    created_at: String(value.created_at),
  };
}

function parseCustomer(value: unknown): ReceiptCustomer | null {
  if (!isRecord(value)) return null;
  if (
    typeof value.name !== "string" ||
    typeof value.phone !== "string" ||
    typeof value.city !== "string" ||
    typeof value.address !== "string"
  ) {
    return null;
  }
  const notes = typeof value.notes === "string" && value.notes ? value.notes : null;
  return {
    name: value.name,
    phone: value.phone,
    city: value.city,
    address: value.address,
    notes,
  };
}

function parseItem(value: unknown): ReceiptItem | null {
  if (!isRecord(value)) return null;
  if (value.kind !== "ready_made" && value.kind !== "custom") return null;
  if (
    typeof value.slug !== "string" ||
    typeof value.title !== "string" ||
    typeof value.garmentType !== "string" ||
    typeof value.colorName !== "string" ||
    typeof value.colorHex !== "string" ||
    typeof value.size !== "string"
  ) {
    return null;
  }
  if (
    !isFiniteNumber(value.quantity) ||
    value.quantity < 1 ||
    !isNonNegativeInt(value.unitPriceCents) ||
    !isNonNegativeInt(value.lineTotalCents)
  ) {
    return null;
  }
  return {
    kind: value.kind,
    slug: value.slug,
    title: value.title,
    garmentType: value.garmentType as GarmentType,
    colorName: value.colorName,
    colorHex: value.colorHex,
    size: value.size as ApparelSize,
    quantity: Math.floor(value.quantity),
    unitPriceCents: value.unitPriceCents,
    lineTotalCents: value.lineTotalCents,
    imageUrl: typeof value.imageUrl === "string" ? value.imageUrl : null,
    previewUrl: typeof value.previewUrl === "string" ? value.previewUrl : null,
  };
}

function parseReceipt(raw: string): OrderReceipt | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isRecord(parsed) || parsed.version !== 1) return null;
  if (!isFiniteNumber(parsed.savedAt)) return null;
  if (Date.now() - parsed.savedAt > RECEIPT_MAX_AGE_MS) return null;

  const order = parseOrder(parsed.order);
  const customer = parseCustomer(parsed.customer);
  if (!order || !customer) return null;

  const items = Array.isArray(parsed.items)
    ? parsed.items
        .map(parseItem)
        .filter((item): item is ReceiptItem => item !== null)
    : [];

  return {
    version: 1,
    savedAt: parsed.savedAt,
    order,
    customer,
    items,
  };
}

/** Persist the receipt for the confirmation page. Never throws. */
export function saveReceipt(
  order: OrderSummary,
  customer: ReceiptCustomer,
  items: ReceiptItem[],
): void {
  const receipt: OrderReceipt = {
    version: 1,
    savedAt: Date.now(),
    order,
    customer,
    items,
  };
  try {
    window.sessionStorage.setItem(
      RECEIPT_STORAGE_KEY,
      JSON.stringify(receipt),
    );
  } catch {
    // Storage unavailable (private mode/quota) — the confirmation page will
    // simply show its "no recent order" state.
  }
}

/** Read and validate the receipt. Returns `null` when missing or invalid. */
export function readReceipt(): OrderReceipt | null {
  let raw: string | null = null;
  try {
    raw = window.sessionStorage.getItem(RECEIPT_STORAGE_KEY);
  } catch {
    return null;
  }
  if (!raw) return null;

  const receipt = parseReceipt(raw);
  if (!receipt) {
    try {
      window.sessionStorage.removeItem(RECEIPT_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
  return receipt;
}

/** Remove the stored receipt (e.g. when the buyer dismisses it). */
export function clearReceipt(): void {
  try {
    window.sessionStorage.removeItem(RECEIPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
