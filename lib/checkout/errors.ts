import type { CheckoutField, CheckoutFieldErrors } from "@/lib/checkout/types";
import { ALEPPO_ONLY_DELIVERY_MESSAGE } from "@/lib/constants";

/**
 * Translate error codes raised by `place_order` (or the checkout service)
 * into customer-facing Arabic messages. Customer-field errors are returned as
 * inline field errors; everything else becomes a form-level message.
 */

export type PlaceOrderErrorDescription = {
  message: string;
  fieldErrors?: CheckoutFieldErrors;
};

const GENERIC_MESSAGE =
  "تعذّر إتمام طلبك بسبب خطأ غير متوقع. يرجى المحاولة مجدداً، وإن استمرت المشكلة تواصل معنا عبر واتساب.";

const STOCK_MESSAGE =
  "عذراً، الكمية المطلوبة من إحدى القطع لم تعد متوفرة بالكامل في المخزون. يرجى تقليل الكمية أو حذف القطعة ثم إعادة المحاولة.";

const UNAVAILABLE_MESSAGE =
  "إحدى القطع في سلتك لم تعد متوفرة حالياً. يرجى مراجعة السلة وحذف القطعة غير المتوفرة ثم إعادة المحاولة.";

const INVALID_ITEM_MESSAGE =
  "إحدى القطع في السلة لم تعد صالحة للطلب. يرجى حذفها وإضافتها إلى السلة من جديد.";

const DESIGN_VERIFY_MESSAGE =
  "تعذّر التحقق من أحد التصاميم الخاصة في طلبك. يرجى إعادة إضافة القطعة المصممة إلى السلة والمحاولة مجدداً.";

const DESIGN_FILES_MESSAGE =
  "تعذّر العثور على ملفات أحد التصاميم الخاصة المرفقة بطلبك. يرجى إعادة إضافة القطعة المصممة إلى السلة والمحاولة مجدداً.";

const FIELD_CODES: Record<
  string,
  { field: CheckoutField; message: string }
> = {
  invalid_customer_name: {
    field: "name",
    message: "يرجى إدخال الاسم الكامل.",
  },
  invalid_customer_phone: {
    field: "phone",
    message: "يرجى إدخال رقم هاتف صحيح.",
  },
  invalid_customer_city: {
    field: "city",
    message: ALEPPO_ONLY_DELIVERY_MESSAGE,
  },
  invalid_customer_address: {
    field: "address",
    message: "يرجى إدخال عنوان التوصيل.",
  },
  invalid_payment_reference: {
    field: "payment_reference",
    message: "رقم عملية التحويل أطول من المسموح (100 حرف كحد أقصى).",
  },
};

const MESSAGES: Record<string, string> = {
  store_not_configured:
    "المتجر غير مهيأ لاستقبال الطلبات حالياً. يرجى المحاولة لاحقاً أو التواصل معنا.",
  unsupported_payment_method:
    "طريقة الدفع المختارة غير متاحة حالياً. يرجى التواصل معنا لإتمام طلبك.",
  sham_cash_not_configured:
    "الدفع عبر شام كاش غير مهيأ بالكامل حالياً. يرجى اختيار الدفع عند الاستلام أو التواصل معنا.",
  empty_order:
    "سلة التسوق فارغة. أضف قطعة واحدة على الأقل قبل إتمام الطلب.",
  invalid_cart:
    "سلة التسوق غير صالحة أو فارغة. يرجى تحديث الصفحة وإعادة إضافة القطع إلى السلة.",
  too_many_items:
    "لا يمكن إتمام الطلب بأكثر من 50 قطعة. يرجى تقليل عدد القطع في السلة.",
  invalid_quantity:
    "الكمية المطلوبة لإحدى القطع غير صحيحة. يرجى تعديل الكمية من السلة والمحاولة مجدداً.",
  variant_unavailable: UNAVAILABLE_MESSAGE,
  product_unavailable: UNAVAILABLE_MESSAGE,
  color_unavailable: UNAVAILABLE_MESSAGE,
  product_not_customizable: INVALID_ITEM_MESSAGE,
  product_not_ready_made: INVALID_ITEM_MESSAGE,
  invalid_item_kind: INVALID_ITEM_MESSAGE,
  authentication_required_for_custom_items: DESIGN_VERIFY_MESSAGE,
  design_not_found: DESIGN_VERIFY_MESSAGE,
  design_not_owned: DESIGN_VERIFY_MESSAGE,
  design_is_empty:
    "أحد التصاميم الخاصة في السلة فارغ. أضف عنصراً واحداً على الأقل إلى التصميم ثم أعد إضافته إلى السلة.",
  invalid_order_files: DESIGN_FILES_MESSAGE,
  invalid_file_role: DESIGN_FILES_MESSAGE,
  invalid_file_bucket: DESIGN_FILES_MESSAGE,
  invalid_file_path: DESIGN_FILES_MESSAGE,
  original_file_not_registered: DESIGN_FILES_MESSAGE,
  unexpected_response: GENERIC_MESSAGE,
};

/** First line of the PostgREST error message, stripped of wrapping quotes. */
export function normalizeRpcErrorCode(
  message: string | null | undefined,
): string {
  const firstLine = (message ?? "").trim().split(/\r?\n/)[0]?.trim() ?? "";
  return firstLine.replace(/^"(.*)"$/, "$1").trim();
}

export function describePlaceOrderError(
  rawCode: string | null | undefined,
): PlaceOrderErrorDescription {
  const code = normalizeRpcErrorCode(rawCode);
  if (!code) return { message: GENERIC_MESSAGE };

  if (code.startsWith("insufficient_stock")) {
    return { message: STOCK_MESSAGE };
  }

  const fieldError = FIELD_CODES[code];
  if (fieldError) {
    return {
      message: "يرجى تصحيح الحقول المحددة أدناه.",
      fieldErrors: { [fieldError.field]: fieldError.message },
    };
  }

  return { message: MESSAGES[code] ?? GENERIC_MESSAGE };
}
