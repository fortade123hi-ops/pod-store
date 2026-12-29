"use server";

import { revalidatePath, updateTag } from "next/cache";
import { recordAdminAudit } from "@/lib/admin/audit";
import { ADMIN_SESSION_EXPIRED_MESSAGE, getAdminUser } from "@/lib/admin/auth";
import type { AdminActionState } from "@/lib/admin/types";
import {
  STUDIO_PATTERN_UPLOAD,
  firstFieldErrors,
  studioPatternFormSchema,
} from "@/lib/admin/validation";
import { STUDIO_PATTERNS_CACHE_TAG } from "@/lib/studio/patterns";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyStoreChange } from "@/lib/telegram/activity";
import { runAfterResponse } from "@/lib/utils/after";
import type { TablesInsert, TablesUpdate } from "@/types/database";

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function readString(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function readCheckbox(formData: FormData, key: string): boolean {
  const value = formData.get(key);
  return value === "on" || value === "true" || value === "1";
}

function parseId(raw: string): string | null {
  const value = raw.trim();
  if (value.length === 0 || value.length > 64) return null;
  return value;
}

const INVALID_ID_MESSAGE =
  "معرّف النقش غير صالح. يرجى تحديث الصفحة والمحاولة مرة أخرى.";
const GENERIC_ERROR = "تعذر حفظ التغييرات. يرجى المحاولة مرة أخرى.";
const NOT_FOUND_MESSAGE =
  "لم يتم العثور على النقش المطلوب. ربما تم حذفه بالفعل.";

const PATTERN_REQUIRED_MESSAGE = "يرجى اختيار ملف صورة للنقش.";
const PATTERN_TYPE_MESSAGE =
  "صيغة الصورة غير مدعومة. الصيغ المسموحة: PNG أو JPG فقط.";
const PATTERN_SIZE_MESSAGE =
  "حجم الصورة أكبر من المسموح (4 ميغابايت كحد أقصى).";
const PATTERN_INVALID_MESSAGE =
  "الملف المختار ليس صورة صالحة بالصيغة المحددة. يرجى اختيار صورة PNG أو JPG سليمة.";
const PATTERN_UPLOAD_FAILED_MESSAGE =
  "تعذّر رفع صورة النقش إلى التخزين. يرجى المحاولة مرة أخرى.";

type StudioPatternMime = (typeof STUDIO_PATTERN_UPLOAD.acceptedTypes)[number];

const PATTERN_EXTENSIONS: Record<StudioPatternMime, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
};

/** Identify PNG/JPEG from magic bytes (never trust the client MIME alone). */
function detectPatternMime(bytes: Uint8Array): StudioPatternMime | null {
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  ) {
    return "image/jpeg";
  }
  return null;
}

/** Expire the cached Studio patterns and refresh every affected page. */
function revalidatePatterns(): void {
  // `updateTag` expires the tag immediately (no stale-while-revalidate), so
  // admin changes show up on the very next Studio page view.
  updateTag(STUDIO_PATTERNS_CACHE_TAG);
  revalidatePath("/admin");
  revalidatePath("/admin/patterns");
  revalidatePath("/studio");
  revalidatePath("/(storefront)/studio", "page");
}

/* ------------------------------------------------------------------ */
/* Actions                                                             */
/* ------------------------------------------------------------------ */

/**
 * Upload a PNG/JPEG pattern image into the public `studio-patterns` bucket and
 * register its `studio_patterns` row. The object path is generated server-side
 * (`patterns/{uuid}.{ext}`). If the DB insert fails, the uploaded object is
 * removed again.
 */
export async function uploadStudioPatternAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const parsed = studioPatternFormSchema.safeParse({
    name: readString(formData, "name"),
    sort_order: readString(formData, "sort_order"),
    is_active: readCheckbox(formData, "is_active"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  const fileEntry = formData.get("image");
  if (!(fileEntry instanceof File) || fileEntry.size === 0) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_REQUIRED_MESSAGE },
    };
  }
  if (fileEntry.size > STUDIO_PATTERN_UPLOAD.maxBytes) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_SIZE_MESSAGE },
    };
  }

  const declaredMime = fileEntry.type.toLowerCase();
  if (
    !(STUDIO_PATTERN_UPLOAD.acceptedTypes as readonly string[]).includes(
      declaredMime,
    )
  ) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_TYPE_MESSAGE },
    };
  }

  let bytes: Buffer;
  try {
    bytes = Buffer.from(await fileEntry.arrayBuffer());
  } catch (error) {
    console.error(
      "[admin/patterns] read uploaded pattern failed:",
      error instanceof Error ? error.message : error,
    );
    return { status: "error", message: PATTERN_UPLOAD_FAILED_MESSAGE };
  }
  if (bytes.byteLength === 0) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_REQUIRED_MESSAGE },
    };
  }
  if (bytes.byteLength > STUDIO_PATTERN_UPLOAD.maxBytes) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_SIZE_MESSAGE },
    };
  }

  const detectedMime = detectPatternMime(bytes);
  if (!detectedMime || detectedMime !== declaredMime) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: { image: PATTERN_INVALID_MESSAGE },
    };
  }

  const objectPath = `patterns/${crypto.randomUUID()}.${PATTERN_EXTENSIONS[detectedMime]}`;

  try {
    const supabase = createAdminClient();
    const { error: uploadError } = await supabase.storage
      .from(STUDIO_PATTERN_UPLOAD.bucket)
      .upload(objectPath, bytes, {
        contentType: detectedMime,
        cacheControl: "31536000",
        upsert: false,
      });

    if (uploadError) {
      console.error(
        "[admin/patterns] upload pattern failed:",
        uploadError.message,
      );
      return { status: "error", message: PATTERN_UPLOAD_FAILED_MESSAGE };
    }

    const payload: TablesInsert<"studio_patterns"> = {
      name: parsed.data.name,
      storage_path: objectPath,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
    };
    const { error: insertError } = await supabase
      .from("studio_patterns")
      .insert(payload);

    if (insertError) {
      console.error(
        "[admin/patterns] insert pattern failed:",
        insertError.code ?? "?",
        insertError.message,
      );
      const { error: cleanupError } = await supabase.storage
        .from(STUDIO_PATTERN_UPLOAD.bucket)
        .remove([objectPath]);
      if (cleanupError) {
        console.error(
          "[admin/patterns] cleanup of orphan pattern failed:",
          cleanupError.message,
        );
      }
      return { status: "error", message: GENERIC_ERROR };
    }
  } catch (error) {
    console.error("[admin/patterns] upload pattern threw:", error);
    return { status: "error", message: PATTERN_UPLOAD_FAILED_MESSAGE };
  }

  recordAdminAudit(admin, {
    action: "pattern.create",
    entityType: "studio_pattern",
    summary: `إضافة نقش «${parsed.data.name}» (${parsed.data.is_active ? "ظاهر في الاستوديو" : "مخفي"})`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🎨",
      title: "تمت إضافة نقش جديد للاستوديو",
      source: "admin",
      details: [
        { label: "النقش", value: parsed.data.name },
        {
          label: "الحالة",
          value: parsed.data.is_active ? "ظاهر في الاستوديو" : "مخفي",
        },
      ],
    }),
  );

  revalidatePatterns();
  return {
    status: "success",
    message: "تمت إضافة النقش بنجاح وأصبح متاحاً في الاستوديو.",
  };
}

/** Update a pattern's name, sort order and visibility. */
export async function updateStudioPatternAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const patternId = parseId(readString(formData, "pattern_id"));
  if (!patternId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  const parsed = studioPatternFormSchema.safeParse({
    name: readString(formData, "name"),
    sort_order: readString(formData, "sort_order"),
    is_active: readCheckbox(formData, "is_active"),
  });
  if (!parsed.success) {
    return {
      status: "error",
      message: "يرجى تصحيح الحقول المحددة.",
      fieldErrors: firstFieldErrors(parsed.error),
    };
  }

  try {
    const supabase = createAdminClient();
    const payload: TablesUpdate<"studio_patterns"> = {
      name: parsed.data.name,
      sort_order: parsed.data.sort_order,
      is_active: parsed.data.is_active,
    };
    const { data, error } = await supabase
      .from("studio_patterns")
      .update(payload)
      .eq("id", patternId)
      .select("id");

    if (error) {
      console.error(
        "[admin/patterns] update pattern failed:",
        error.code ?? "?",
        error.message,
      );
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data || data.length === 0) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }
  } catch (error) {
    console.error("[admin/patterns] update pattern threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "pattern.update",
    entityType: "studio_pattern",
    entityId: patternId,
    summary: `تعديل نقش «${parsed.data.name}» (${parsed.data.is_active ? "ظاهر في الاستوديو" : "مخفي"})`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🎨",
      title: "تم تعديل نقش في الاستوديو",
      source: "admin",
      details: [
        { label: "النقش", value: parsed.data.name },
        {
          label: "الحالة",
          value: parsed.data.is_active ? "ظاهر في الاستوديو" : "مخفي",
        },
      ],
    }),
  );

  revalidatePatterns();
  return { status: "success", message: "تم حفظ تعديلات النقش بنجاح." };
}

/** Delete a pattern row and its backing storage object (best-effort). */
export async function deleteStudioPatternAction(
  _prevState: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const admin = await getAdminUser();
  if (!admin) {
    return { status: "error", message: ADMIN_SESSION_EXPIRED_MESSAGE };
  }

  const patternId = parseId(readString(formData, "pattern_id"));
  if (!patternId) {
    return { status: "error", message: INVALID_ID_MESSAGE };
  }

  let deletedName = "نقش";
  let storagePath: string | null = null;

  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("studio_patterns")
      .delete()
      .eq("id", patternId)
      .select("name, storage_path");

    if (error) {
      console.error(
        "[admin/patterns] delete pattern failed:",
        error.code ?? "?",
        error.message,
      );
      return { status: "error", message: GENERIC_ERROR };
    }
    if (!data || data.length === 0) {
      return { status: "error", message: NOT_FOUND_MESSAGE };
    }

    deletedName = data[0].name;
    storagePath = data[0].storage_path;

    // Storage cleanup is best-effort so a successful row delete is never
    // reported as failed.
    if (storagePath) {
      const { error: removeError } = await supabase.storage
        .from(STUDIO_PATTERN_UPLOAD.bucket)
        .remove([storagePath]);
      if (removeError) {
        console.error(
          "[admin/patterns] cleanup of deleted pattern failed:",
          removeError.message,
        );
      }
    }
  } catch (error) {
    console.error("[admin/patterns] delete pattern threw:", error);
    return { status: "error", message: GENERIC_ERROR };
  }

  recordAdminAudit(admin, {
    action: "pattern.delete",
    entityType: "studio_pattern",
    entityId: patternId,
    summary: `حذف نقش «${deletedName}»`,
  });

  runAfterResponse(() =>
    notifyStoreChange({
      icon: "🗑",
      title: "تم حذف نقش من الاستوديو",
      source: "admin",
      details: [{ label: "النقش", value: deletedName }],
    }),
  );

  revalidatePatterns();
  return { status: "success", message: "تم حذف النقش بنجاح." };
}
