import type { Enums } from "@/types/database";

/**
 * Arabic labels for order/payment enums. Shared by checkout, order
 * confirmation and (later) the admin dashboard.
 */

export type OrderStatus = Enums<"order_status">;
export type PaymentStatus = Enums<"payment_status">;
export type PaymentMethod = Enums<"payment_method">;

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "in_production",
  "ready",
  "shipped",
  "delivered",
  "cancelled",
] as const satisfies readonly OrderStatus[];

export const PAYMENT_STATUSES = [
  "unpaid",
  "paid",
  "refunded",
  "failed",
] as const satisfies readonly PaymentStatus[];

export const PAYMENT_METHODS = [
  "cod",
  "sham_cash",
] as const satisfies readonly PaymentMethod[];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cod: "الدفع عند الاستلام",
  sham_cash: "شام كاش (عربون مقدّم)",
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "بانتظار التأكيد",
  confirmed: "تم تأكيد الطلب",
  in_production: "قيد التجهيز والطباعة",
  ready: "جاهز للتوصيل",
  shipped: "قيد التوصيل",
  delivered: "تم التسليم",
  cancelled: "ملغى",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: "غير مدفوع",
  paid: "مدفوع",
  refunded: "مسترد",
  failed: "فشل الدفع",
};
