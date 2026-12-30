import type { SupabaseClient } from "@supabase/supabase-js";
import type { CustomCartFile, CustomCartItem } from "@/lib/cart/types";
import type {
  ApparelSize,
  CatalogColor,
  CatalogProduct,
  CatalogVariant,
} from "@/lib/catalog/types";
import { normalizeHex } from "@/lib/color";
import {
  countLayersInState,
  createStudioId,
  getPreviewSide,
  serializeCanvasState,
} from "@/lib/studio/canvas";
import { persistedCanvasStateSchema } from "@/lib/studio/schema";
import {
  DESIGN_ASSETS_BUCKET,
  DESIGN_PREVIEWS_BUCKET,
  MAX_PREVIEW_FILE_BYTES,
} from "@/lib/studio/constants";
import type {
  ImageLayer,
  PreviewRender,
  StudioCanvasState,
  StudioSide,
} from "@/lib/studio/types";
import { createClient } from "@/lib/supabase/client";
import type { Database, Json } from "@/types/database";

/**
 * Browser-side persistence for the Design Studio.
 *
 * On "add to cart" we:
 *  1. ensure an anonymous Supabase session (guest checkout identity),
 *  2. render + upload low-res mockup previews (`design-previews`),
 *  3. upload the untouched original images (`design-assets`),
 *  4. insert a `submitted` design with its `canvas_state` snapshot,
 *  5. register every original in `design_assets` (required by `place_order`),
 *  6. return the `CustomCartItem` (with the file manifest) for the cart store.
 */

export type StudioErrorCode =
  | "not_configured"
  | "auth_failed"
  | "invalid_design"
  | "too_many_files"
  | "preview_failed"
  | "upload_failed"
  | "save_failed";

const ERROR_MESSAGES: Record<StudioErrorCode, string> = {
  not_configured:
    "استوديو التصميم غير متاح حالياً لأن المتجر لم يُربط بقاعدة البيانات بعد.",
  auth_failed:
    "تعذّر تجهيز جلسة الزائر لحفظ تصميمك. يرجى المحاولة مجدداً بعد قليل.",
  invalid_design: "أضف صورة أو نصاً واحداً على الأقل قبل الإضافة إلى السلة.",
  too_many_files:
    "التصميم يحتوي صوراً أكثر من الحد المسموح (23 صورة كحد أقصى مع المعاينات). يرجى حذف بعض الصور.",
  preview_failed: "تعذّر إنشاء معاينة التصميم. يرجى المحاولة مجدداً.",
  upload_failed:
    "تعذّر رفع ملفات التصميم. تحقق من اتصالك بالإنترنت ثم أعد المحاولة.",
  save_failed: "تعذّر حفظ التصميم. يرجى المحاولة مجدداً.",
};

class StudioError extends Error {
  readonly code: StudioErrorCode;
  constructor(code: StudioErrorCode) {
    super(code);
    this.name = "StudioError";
    this.code = code;
  }
}

export type SubmitDesignInput = {
  product: CatalogProduct;
  color: CatalogColor;
  variant: CatalogVariant;
  size: ApparelSize;
  quantity: number;
  state: StudioCanvasState;
};

export type SubmitDesignResult =
  | { ok: true; item: CustomCartItem }
  | { ok: false; code: StudioErrorCode; message: string };

async function ensureStudioUser(
  supabase: SupabaseClient<Database>,
): Promise<{ id: string }> {
  const { data: sessionData, error: sessionError } =
    await supabase.auth.getSession();
  if (!sessionError && sessionData.session?.user) {
    return sessionData.session.user;
  }

  const { data, error } = await supabase.auth.signInAnonymously();
  if (error || !data.user) {
    console.error("[studio] anonymous sign-in failed:", error?.message);
    throw new StudioError("auth_failed");
  }
  return data.user;
}

function safeFileToken(value: string): string {
  return value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 48) || "layer";
}

function buildManifestPaths(uid: string, designId: string, side: StudioSide) {
  return {
    preview: `${uid}/${designId}/preview-${side}.jpg`,
  };
}

export async function submitDesign(
  input: SubmitDesignInput,
): Promise<SubmitDesignResult> {
  const { product, color, variant, size, state } = input;

  try {
    if (countLayersInState(state) === 0) {
      throw new StudioError("invalid_design");
    }

    const snapshot = serializeCanvasState(state);
    const parsedSnapshot = persistedCanvasStateSchema.safeParse(snapshot);
    if (!parsedSnapshot.success) {
      console.warn(
        "[studio] canvas snapshot failed validation:",
        parsedSnapshot.error.message,
      );
      throw new StudioError("save_failed");
    }

    const sides: StudioSide[] = (["front", "back"] as const).filter(
      (side) => state[side].length > 0,
    );
    const imageEntries = sides.flatMap((side) =>
      state[side]
        .filter((layer) => layer.type === "image")
        .map((layer) => ({ side, layer })),
    );
    // One preview per used side + one original per image layer (max 25 files).
    if (sides.length + imageEntries.length > 25) {
      throw new StudioError("too_many_files");
    }

    let supabase: SupabaseClient<Database>;
    try {
      supabase = createClient();
    } catch {
      throw new StudioError("not_configured");
    }

    const user = await ensureStudioUser(supabase);
    const uid = user.id;
    const designId = createStudioId();

    // Lazy-load Konva only when actually rendering (keeps the page light and
    // avoids evaluating Konva during server rendering).
    let previewModule: typeof import("@/lib/studio/preview");
    try {
      previewModule = await import("@/lib/studio/preview");
    } catch (error) {
      console.error("[studio] preview module failed to load:", error);
      throw new StudioError("preview_failed");
    }

    const previews: PreviewRender[] = [];
    for (const side of sides) {
      let render: PreviewRender;
      try {
        render = await previewModule.renderPreview({
          garmentType: product.garmentType,
          colorHex: normalizeHex(color.hexCode) ?? "#FFFFFF",
          side,
          layers: state[side],
        });
      } catch (error) {
        console.error("[studio] preview render failed:", error);
        throw new StudioError("preview_failed");
      }
      if (render.sizeBytes <= 0 || render.sizeBytes > MAX_PREVIEW_FILE_BYTES) {
        console.error("[studio] preview too large:", render.sizeBytes);
        throw new StudioError("preview_failed");
      }
      previews.push(render);
    }

    // 1) Original, unmodified uploads.
    const originalUploads: Array<{
      side: StudioSide;
      path: string;
      layer: ImageLayer;
    }> = [];

    for (const { side, layer } of imageEntries) {
      const ext = layer.mimeType === "image/png" ? "png" : "jpg";
      const path = `${uid}/${designId}/original-${side}-${safeFileToken(layer.id)}.${ext}`;
      const { error } = await supabase.storage
        .from(DESIGN_ASSETS_BUCKET)
        .upload(path, layer.file, {
          contentType: layer.mimeType,
          upsert: false,
          cacheControl: "3600",
        });
      if (error) {
        console.error("[studio] original upload failed:", error.message);
        throw new StudioError("upload_failed");
      }
      originalUploads.push({ side, path, layer });
    }

    // 2) Low-resolution mockup previews.
    const previewPaths = new Map<StudioSide, string>();
    for (const preview of previews) {
      const path = buildManifestPaths(uid, designId, preview.side).preview;
      const blob = previewModule.dataUrlToBlob(preview.dataUrl);
      const { error } = await supabase.storage
        .from(DESIGN_PREVIEWS_BUCKET)
        .upload(path, blob, {
          contentType: preview.mimeType,
          upsert: false,
          cacheControl: "3600",
        });
      if (error) {
        console.error("[studio] preview upload failed:", error.message);
        throw new StudioError("upload_failed");
      }
      previewPaths.set(preview.side, path);
    }

    // 3) Design row (submitted, so it shows up for the admin print queue).
    const garmentHex = normalizeHex(color.hexCode) ?? "#FFFFFF";
    const { error: designError } = await supabase.from("designs").insert({
      id: designId,
      user_id: uid,
      name: `${product.title} — ${color.name}`.slice(0, 120),
      blank_product_id: product.id,
      blank_color_id: color.id,
      garment_color_hex: garmentHex,
      canvas_state: parsedSnapshot.data as unknown as Json,
      status: "submitted",
    });
    if (designError) {
      console.error("[studio] design insert failed:", designError.message);
      throw new StudioError("save_failed");
    }

    // 4) Original asset registry (checked by `place_order`).
    if (originalUploads.length > 0) {
      const assetRows = originalUploads.map(({ side, path, layer }) => ({
        design_id: designId,
        user_id: uid,
        side,
        storage_path: path,
        original_filename: layer.originalFilename.slice(0, 200),
        mime_type: layer.mimeType,
        file_size_bytes: layer.fileSizeBytes,
        width_px: layer.naturalWidth,
        height_px: layer.naturalHeight,
        quality: layer.quality,
      }));
      const { error: assetsError } = await supabase
        .from("design_assets")
        .insert(assetRows);
      if (assetsError) {
        console.error("[studio] assets insert failed:", assetsError.message);
        throw new StudioError("save_failed");
      }
    }

    // 5) File manifest for checkout / `place_order`.
    const files: CustomCartFile[] = [];
    for (const preview of previews) {
      const path = previewPaths.get(preview.side);
      if (!path) continue;
      files.push({
        role: "preview",
        side: preview.side,
        bucket: DESIGN_PREVIEWS_BUCKET,
        path,
        mime_type: preview.mimeType,
        width_px: preview.width,
        height_px: preview.height,
        file_size_bytes: preview.sizeBytes,
      });
    }
    for (const upload of originalUploads) {
      files.push({
        role: "original",
        side: upload.side,
        bucket: DESIGN_ASSETS_BUCKET,
        path: upload.path,
        mime_type: upload.layer.mimeType,
        width_px: upload.layer.naturalWidth,
        height_px: upload.layer.naturalHeight,
        file_size_bytes: upload.layer.fileSizeBytes,
      });
    }

    const previewSide = getPreviewSide(state) ?? "front";
    const previewUrl =
      previews.find((preview) => preview.side === previewSide)?.dataUrl ??
      previews[0]?.dataUrl ??
      null;

    const maxQuantity = Math.max(1, variant.stockQuantity);
    const quantity = Math.min(
      Math.max(1, Math.floor(input.quantity) || 1),
      50,
      maxQuantity,
    );

    const item: CustomCartItem = {
      kind: "custom",
      key: `custom:${variant.id}:${designId}`,
      slug: product.slug,
      productId: product.id,
      variantId: variant.id,
      title: product.title,
      garmentType: product.garmentType,
      colorName: color.name,
      colorHex: garmentHex,
      size,
      unitPriceCents: variant.priceCents,
      quantity,
      maxQuantity,
      designId,
      previewUrl,
      designSnapshot: parsedSnapshot.data as unknown as Json,
      files,
    };

    return { ok: true, item };
  } catch (error) {
    if (error instanceof StudioError) {
      return {
        ok: false,
        code: error.code,
        message: ERROR_MESSAGES[error.code],
      };
    }
    console.error("[studio] unexpected submit error:", error);
    return {
      ok: false,
      code: "save_failed",
      message: ERROR_MESSAGES.save_failed,
    };
  }
}
