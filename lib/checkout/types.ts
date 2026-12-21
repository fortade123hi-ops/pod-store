import type { CustomCartFile } from "@/lib/cart/types";
import type {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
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
  /** Optional Sham Cash transfer reference; ignored for COD. */
  payment_reference?: string;
  items: PlaceOrderItem[];
};

/** Serializable payment option passed from the checkout page to the form. */
export type CheckoutProviderOption = {
  id: PaymentMethod;
  label: string;
  description: string;
  /** Sham Cash only: deposit percentage, destination account and note. */
  depositPercent?: number;
  accountNumber?: string | null;
  accountName?: string | null;
  instructions?: string | null;
};

/** Summary returned by `place_order` (jsonb). */
export type OrderSummary = {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  currency: string;
  subtotal: number;
  shipping_fee: number;
  total: number;
  deposit_amount: number;
  remaining_amount: number;
  deposit_percent: number;
  payment_reference: string | null;
  payment_account_number: string | null;
  payment_account_name: string | null;
  payment_instructions: string | null;
  created_at: string;
};

export type CheckoutField =
  | "name"
  | "phone"
  | "city"
  | "address"
  | "notes"
  | "payment_reference";

export type CheckoutFieldErrors = Partial<Record<CheckoutField, string>>;

export const CHECKOUT_FIELDS: readonly CheckoutField[] = [
  "name",
  "phone",
  "city",
  "address",
  "notes",
  "payment_reference",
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
