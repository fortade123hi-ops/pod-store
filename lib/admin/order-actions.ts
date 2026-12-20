"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type { AdminActionState } from "@/lib/admin/types";
import { firstFieldErrors, orderUpdateSchema } from "@/lib/admin/validation";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/labels";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/**
 * Update an order's fulfilment status, payment status and internal admin
 * notes. Guarded by the admin session + database role check.
 */
export async function updateOrderAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const parsed = orderUpdateSchema.safeParse({
    order_id: readString(formData, "order_id"),
    status: readString(formData, "status"),
    payment_status: readString(formData, "payment_status"),
    admin_notes: readString(formData, "admin_notes"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const { order_id, status, payment_status, admin_notes } = parsed.data;
  const nextNotes = admin_notes === "" ? null : admin_notes;

  let previousOrder: {
    order_number: string;
    customer_name: string;
    status: OrderStatus;
    payment_status: PaymentStatus;
    admin_notes: string | null;
  } | null = null;

  try {
    const supabase = createAdminClient();
    const { data: existingOrder } = await supabase
      .from("orders")
      .select(
        "order_number, customer_name, status, payment_status, admin_notes",
      )
      .eq("id", order_id)
      .maybeSingle();
    previousOrder = existingOrder ?? null;

    const { data, error } = await supabase
      .from("orders")
      .update({
        status,
        payment_status,
        admin_notes: nextNotes,
      })
      .eq("id", order_id)
      .select("id");

    if (error) {
      console.error("[admin/orders] update failed:", error.message);
      return {
        status: "error",
        message: "تعذر حفظ تحديثات الطلب. يرجى المحاولة مرة أخرى.",
      };
    }
    if (!data || data.length === 0) {
      return {
        status: "error",
        message: "لم يتم العثور على الطلب المطلوب. ربما تم حذفه.",
      };
    }
  } catch (error) {
    console.error("[admin/orders] update threw:", error);
    return {
      status: "error",
      message: "تعذر حفظ تحديثات الطلب. يرجى المحاولة مرة أخرى.",
    };
  }

  const orderChanges: string[] = [];
  if (previousOrder) {
    if (previousOrder.status !== status) {
      orderChanges.push(
        `• الحالة: ${ORDER_STATUS_LABELS[previousOrder.status]} → ${ORDER_STATUS_LABELS[status]}`,
      );
    }
    if (previousOrder.payment_status !== payment_status) {
      orderChanges.push(
        `• الدفع: ${PAYMENT_STATUS_LABELS[previousOrder.payment_status]} → ${PAYMENT_STATUS_LABELS[payment_status]}`,
      );
    }
    if ((previousOrder.admin_notes ?? null) !== nextNotes) {
      orderChanges.push("• الملاحظات الداخلية: تم التحديث");
    }
  }
  if (orderChanges.length > 0) {
    const orderAlert = {
      icon: "📦",
      title: "تم تحديث طلب",
      source: "admin" as const,
      details: [
        { label: "الطلب", value: previousOrder?.order_number ?? order_id },
        { label: "العميل", value: previousOrder?.customer_name ?? "" },
      ],
      lines: orderChanges,
    };
    runAfterResponse(() => notifyStoreChange(orderAlert));
  }

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order_id}`);

  return { status: "success", message: "تم حفظ تحديثات الطلب بنجاح." };
}
