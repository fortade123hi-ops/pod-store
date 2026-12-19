import type { CustomCartFile } from "@/lib/cart/types";
import type {
  OrderStatus,
  PaymentMethod,
} from "@/lib/orders/labels";
import type { Json } from "@/types/database";

export type { OrderStatus, PaymentMethod };

/** Validated customer details, normalised on the server before `place_order`. */
export type CheckoutCustomer = {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
};

/** One line validated from the checkout form (carries `title` for error messages only). */
export type CheckoutLine =
  | {
      kind: "ready_made";
      variant_id: string;
      quantity: number;
      title?: string;
    }
  | {
      kind: "custom";
      variant_id: string;
      quantity: number;
      title?: string;
      design_id: string;
      design_snapshot: Json;
      files: CustomCartFile[];
    };

/** `place_order` item contract (no display-only fields). */
export type PlaceOrderItem =
  | {
      kind: "ready_made";
      variant_id: string;
      quantity: number;
    }
  | {
      kind: "custom";
      variant_id: string;
      quantity: number;
      design_id: string;
      design_snapshot: Json;
      files: CustomCartFile[];
    };

export type PlaceOrderPayload = {
  customer: CheckoutCustomer;
  payment_method: PaymentMethod;
  items: PlaceOrderItem[];
};

/** Summary returned by `place_order` (jsonb). */
export type OrderSummary = {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  currency: string;
  subtotal: number;
  shipping_fee: number;
  total: number;
  created_at: string;
};

export type CheckoutField = "name" | "phone" | "city" | "address" | "notes";

export type CheckoutFieldErrors = Partial<Record<CheckoutField, string>>;

export const CHECKOUT_FIELDS: readonly CheckoutField[] = [
  "name",
  "phone",
  "city",
  "address",
  "notes",
];

/** Result returned by the `placeOrderAction` server action. */
export type PlaceOrderActionResult =
  | {
      status: "success";
      order: OrderSummary;
      /** Normalised customer details echoed back for the order receipt. */
      customer: CheckoutCustomer;
      /** In-app confirmation path (or external URL for future gateways). */
      redirectTo: string;
    }
  | {
      status: "error";
      message: string;
      fieldErrors?: CheckoutFieldErrors;
      code?: string;
    };
