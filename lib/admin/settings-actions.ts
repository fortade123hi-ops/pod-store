"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type { AdminActionState } from "@/lib/admin/types";
import { firstFieldErrors, settingsFormSchema } from "@/lib/admin/validation";
import { CATALOG_CACHE_TAG } from "@/lib/catalog/queries";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  formatUsdCents,
  formatUsdCentsOrNone,
  notifyStoreChange,
} from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readCheckbox(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

/**
 * Update the single `store_settings` row (id = 1): SYP exchange rate,
 * shipping fee, free-shipping threshold, COD toggle and contact details.
 */
export async function updateSettingsAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const parsed = settingsFormSchema.safeParse({
    store_name: readString(formData, "store_name"),
    syp_exchange_rate: readString(formData, "syp_exchange_rate"),
    shipping_fee: readString(formData, "shipping_fee"),
    free_shipping_threshold: readString(formData, "free_shipping_threshold"),
    cod_enabled: readCheckbox(formData, "cod_enabled"),
    whatsapp_number: readString(formData, "whatsapp_number"),
    contact_email: readString(formData, "contact_email"),
    contact_phone: readString(formData, "contact_phone"),
  });

  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const values = {
    store_name: parsed.data.store_name,
    currency: "USD",
    syp_exchange_rate: parsed.data.syp_exchange_rate,
    shipping_fee: parsed.data.shipping_fee,
    free_shipping_threshold: parsed.data.free_shipping_threshold,
    cod_enabled: parsed.data.cod_enabled,
    whatsapp_number: parsed.data.whatsapp_number,
    contact_email: parsed.data.contact_email,
    contact_phone: parsed.data.contact_phone,
  };

  let previousSettings: {
    store_name: string;
    syp_exchange_rate: number;
    shipping_fee: number;
    free_shipping_threshold: number | null;
    cod_enabled: boolean;
    whatsapp_number: string | null;
    contact_email: string | null;
    contact_phone: string | null;
  } | null = null;

  try {
    const supabase = createAdminClient();
    const { data: existing, error: existingError } = await supabase
      .from("store_settings")
      .select(
        "store_name, syp_exchange_rate, shipping_fee, free_shipping_threshold, cod_enabled, whatsapp_number, contact_email, contact_phone",
      )
      .eq("id", 1)
      .maybeSingle();

    if (existingError) {
      console.error(
        "[admin/settings] failed to read row:",
        existingError.message,
      );
      return {
        status: "error",
        message: "تعذر حفظ إعدادات المتجر. يرجى المحاولة مرة أخرى.",
      };
    }
    previousSettings = existing ?? null;

    const { error } = existing
      ? await supabase.from("store_settings").update(values).eq("id", 1)
      : await supabase
          .from("store_settings")
          .insert({ id: 1, ...values });

    if (error) {
      console.error("[admin/settings] update failed:", error.message);
      return {
        status: "error",
        message: "تعذر حفظ إعدادات المتجر. يرجى المحاولة مرة أخرى.",
      };
    }
  } catch (error) {
    console.error("[admin/settings] update threw:", error);
    return {
      status: "error",
      message: "تعذر حفظ إعدادات المتجر. يرجى المحاولة مرة أخرى.",
    };
  }

  const formatSettingText = (value: string | null): string =>
    value && value.length > 0 ? value : "—";
  const settingsChanges: string[] = [];
  const prev = previousSettings;
  if (!prev) {
    settingsChanges.push(`• اسم المتجر: ${values.store_name}`);
    settingsChanges.push(`• سعر الصرف: ${values.syp_exchange_rate}`);
    settingsChanges.push(
      `• رسوم التوصيل: ${formatUsdCents(values.shipping_fee)}`,
    );
    settingsChanges.push(
      `• حد التوصيل المجاني: ${formatUsdCentsOrNone(values.free_shipping_threshold)}`,
    );
    settingsChanges.push(
      `• الدفع عند الاستلام: ${values.cod_enabled ? "مفعّل" : "معطّل"}`,
    );
    settingsChanges.push(
      `• واتساب: ${formatSettingText(values.whatsapp_number)}`,
    );
    settingsChanges.push(
      `• البريد الإلكتروني: ${formatSettingText(values.contact_email)}`,
    );
    settingsChanges.push(
      `• رقم التواصل: ${formatSettingText(values.contact_phone)}`,
    );
  } else {
    if (prev.store_name !== values.store_name) {
      settingsChanges.push(
        `• اسم المتجر: ${prev.store_name} → ${values.store_name}`,
      );
    }
    if (Number(prev.syp_exchange_rate) !== values.syp_exchange_rate) {
      settingsChanges.push(
        `• سعر الصرف: ${Number(prev.syp_exchange_rate)} → ${values.syp_exchange_rate}`,
      );
    }
    if (prev.shipping_fee !== values.shipping_fee) {
      settingsChanges.push(
        `• رسوم التوصيل: ${formatUsdCents(prev.shipping_fee)} → ${formatUsdCents(values.shipping_fee)}`,
      );
    }
    if (
      (prev.free_shipping_threshold ?? null) !==
      values.free_shipping_threshold
    ) {
      settingsChanges.push(
        `• حد التوصيل المجاني: ${formatUsdCentsOrNone(prev.free_shipping_threshold)} → ${formatUsdCentsOrNone(values.free_shipping_threshold)}`,
      );
    }
    if (prev.cod_enabled !== values.cod_enabled) {
      settingsChanges.push(
        `• الدفع عند الاستلام: ${prev.cod_enabled ? "مفعّل" : "معطّل"} → ${values.cod_enabled ? "مفعّل" : "معطّل"}`,
      );
    }
    if ((prev.whatsapp_number ?? null) !== values.whatsapp_number) {
      settingsChanges.push(
        `• واتساب: ${formatSettingText(prev.whatsapp_number)} → ${formatSettingText(values.whatsapp_number)}`,
      );
    }
    if ((prev.contact_email ?? null) !== values.contact_email) {
      settingsChanges.push(
        `• البريد الإلكتروني: ${formatSettingText(prev.contact_email)} → ${formatSettingText(values.contact_email)}`,
      );
    }
    if ((prev.contact_phone ?? null) !== values.contact_phone) {
      settingsChanges.push(
        `• رقم التواصل: ${formatSettingText(prev.contact_phone)} → ${formatSettingText(values.contact_phone)}`,
      );
    }
  }
  if (settingsChanges.length > 0) {
    const settingsAlert = {
      icon: "⚙️",
      title: "تم تحديث إعدادات المتجر",
      source: "admin" as const,
      lines: settingsChanges,
    };
    runAfterResponse(() => notifyStoreChange(settingsAlert));
  }

  // Storefront reads live in the cached catalog (tagged "catalog"); mark it
  // stale so the new exchange rate / shipping fee / WhatsApp number propagate.
  revalidateTag(CATALOG_CACHE_TAG, "max");
  revalidatePath("/admin/settings");
  revalidatePath("/admin");

  return { status: "success", message: "تم حفظ إعدادات المتجر بنجاح." };
}
