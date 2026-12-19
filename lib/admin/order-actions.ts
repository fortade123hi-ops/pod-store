"use server";

import { revalidatePath } from "next/cache";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type { AdminActionState } from "@/lib/admin/types";
import { firstFieldErrors, orderUpdateSchema } from "@/lib/admin/validation";
import { createAdminClient } from "@/lib/supabase/admin";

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

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("orders")
      .update({
        status,
        payment_status,
        admin_notes: admin_notes === "" ? null : admin_notes,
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

  revalidatePath("/admin");
  revalidatePath("/admin/orders");
  revalidatePath(`/admin/orders/${order_id}`);

  return { status: "success", message: "تم حفظ تحديثات الطلب بنجاح." };
}
