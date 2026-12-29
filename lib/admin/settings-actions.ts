"use server";

import { revalidatePath, updateTag } from "next/cache";
import { recordAdminAudit } from "@/lib/admin/audit";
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
    sham_cash_enabled: readCheckbox(formData, "sham_cash_enabled"),
    sham_cash_deposit_percent: readString(
      formData,
      "sham_cash_deposit_percent",
    ),
    sham_cash_account_number: readString(formData, "sham_cash_account_number"),
    sham_cash_account_name: readString(formData, "sham_cash_account_name"),
    sham_cash_instructions: readString(formData, "sham_cash_instructions"),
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
    sham_cash_enabled: parsed.data.sham_cash_enabled,
    sham_cash_deposit_percent: parsed.data.sham_cash_deposit_percent,
    sham_cash_account_number: parsed.data.sham_cash_account_number,
    sham_cash_account_name: parsed.data.sham_cash_account_name,
    sham_cash_instructions: parsed.data.sham_cash_instructions,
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
    sham_cash_enabled: boolean;
    sham_cash_deposit_percent: number;
    sham_cash_account_number: string | null;
    sham_cash_account_name: string | null;
    sham_cash_instructions: string | null;
    whatsapp_number: string | null;
    contact_email: string | null;
    contact_phone: string | null;
  } | null = null;

  try {
    const supabase = createAdminClient();
    const { data: existing, error: existingError } = await supabase
      .from("store_settings")
      .select(
        "store_name, syp_exchange_rate, shipping_fee, free_shipping_threshold, cod_enabled, sham_cash_enabled, sham_cash_deposit_percent, sham_cash_account_number, sham_cash_account_name, sham_cash_instructions, whatsapp_number, contact_email, contact_phone",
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
      `• شام كاش: ${values.sham_cash_enabled ? "مفعّل" : "معطّل"}`,
    );
    settingsChanges.push(
      `• نسبة عربون شام كاش: ${values.sham_cash_deposit_percent}%`,
    );
    settingsChanges.push(
      `• حساب شام كاش: ${formatSettingText(values.sham_cash_account_number)}`,
    );
    settingsChanges.push(
      `• اسم مستلم شام كاش: ${formatSettingText(values.sham_cash_account_name)}`,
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
    if (prev.sham_cash_enabled !== values.sham_cash_enabled) {
      settingsChanges.push(
        `• شام كاش: ${prev.sham_cash_enabled ? "مفعّل" : "معطّل"} → ${values.sham_cash_enabled ? "مفعّل" : "معطّل"}`,
      );
    }
    if (
      Number(prev.sham_cash_deposit_percent) !==
      values.sham_cash_deposit_percent
    ) {
      settingsChanges.push(
        `• نسبة عربون شام كاش: ${prev.sham_cash_deposit_percent}% → ${values.sham_cash_deposit_percent}%`,
      );
    }
    if (
      (prev.sham_cash_account_number ?? null) !==
      values.sham_cash_account_number
    ) {
      settingsChanges.push(
        `• حساب شام كاش: ${formatSettingText(prev.sham_cash_account_number)} → ${formatSettingText(values.sham_cash_account_number)}`,
      );
    }
    if (
      (prev.sham_cash_account_name ?? null) !== values.sham_cash_account_name
    ) {
      settingsChanges.push(
        `• اسم مستلم شام كاش: ${formatSettingText(prev.sham_cash_account_name)} → ${formatSettingText(values.sham_cash_account_name)}`,
      );
    }
    if (
      (prev.sham_cash_instructions ?? null) !== values.sham_cash_instructions
    ) {
      settingsChanges.push("• تعليمات شام كاش: تم تحديثها");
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
  recordAdminAudit(admin, {
    action: "settings.update",
    entityType: "store_settings",
    entityId: "1",
    summary:
      settingsChanges.length > 0
        ? `تحديث إعدادات المتجر: ${settingsChanges.join(" ")}`
        : "حفظ إعدادات المتجر (بدون تغييرات)",
  });

  if (settingsChanges.length > 0) {
    const settingsAlert = {
      icon: "⚙️",
      title: "تم تحديث إعدادات المتجر",
      source: "admin" as const,
      lines: settingsChanges,
    };
    runAfterResponse(() => notifyStoreChange(settingsAlert));
  }

  // Storefront reads live in the cached catalog (tagged "catalog"). Expire it
  // immediately with `updateTag` (no stale-while-revalidate) so payment method
  // and shipping changes appear on the very next page view.
  updateTag(CATALOG_CACHE_TAG);
  revalidatePath("/checkout");
  revalidatePath("/admin/settings");
  revalidatePath("/admin");

  return { status: "success", message: "تم حفظ إعدادات المتجر بنجاح." };
}
