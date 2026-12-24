import type { ApparelSize, GarmentType } from "@/lib/catalog/types";
import type { OrderStatus } from "@/lib/orders/labels";

/** Shared order-tracking types (safe to import from client components). */

export type TrackField = "order_number" | "phone";

export type TrackFieldErrors = Partial<Record<TrackField, string>>;

export type TrackedOrderItem = {
  id: string;
  kind: "ready_made" | "custom";
  productTitle: string;
  garmentType: GarmentType;
  colorName: string;
  colorHex: string;
  size: ApparelSize;
  quantity: number;
  lineTotalCents: number;
};

export type TrackedOrder = {
  orderNumber: string;
  status: OrderStatus;
  createdAt: string;
  city: string;
  /** True when the delivery city is Aleppo. */
  isAleppo: boolean;
  /** Optional carrier tracking number entered by the store admin. */
  trackingNumber: string | null;
  totalCents: number;
  itemCount: number;
  items: TrackedOrderItem[];
};

/** Result returned by `trackOrderAction`. */
export type TrackOrderResult =
  | {
      status: "success";
      order: TrackedOrder;
    }
  | {
      status: "error";
      message: string;
      fieldErrors?: TrackFieldErrors;
    };
