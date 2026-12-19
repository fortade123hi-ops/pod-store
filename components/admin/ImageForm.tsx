"use client";

import {
  useActionState,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { Save, Upload } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import {
  saveProductImageAction,
  uploadProductImageAction,
} from "@/lib/admin/product-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { PRODUCT_IMAGE_UPLOAD } from "@/lib/admin/validation";
import { productImageUrl } from "@/lib/catalog/images";
import { cn } from "@/lib/utils";

export type ProductImageInitial = {
  id: string;
  storage_path: string;
  alt: string | null;
  sort_order: number;
};

type ImageFormProps = {
  productId: string;
  /** Existing image row to edit; omit to render the direct-upload add form. */
  image?: ProductImageInitial;
  nextSortOrder?: number;
};

const FILE_REQUIRED_MESSAGE = "يرجى اختيار ملف صورة للرفع.";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ميغابايت`;
}

/**
 * Add/edit form for a product image row.
 *
 * - Add mode (`image` omitted): picks an image file from the device, previews
 *   it and uploads it straight to the public `product-images` bucket through
 *   `uploadProductImageAction` (server generates the object path).
 * - Edit mode: keeps manual editing of an existing row's object path, alt
 *   text and sort order via `saveProductImageAction`.
 */
export function ImageForm({
  productId,
  image,
  nextSortOrder = 0,
}: ImageFormProps) {
  const isEdit = Boolean(image);
  const [state, formAction, pending] = useActionState(
    isEdit ? saveProductImageAction : uploadProductImageAction,
    IDLE_ADMIN_ACTION_STATE,
  );

  const [storagePath, setStoragePath] = useState(image?.storage_path ?? "");
  const [alt, setAlt] = useState(image?.alt ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(image?.sort_order ?? nextSortOrder),
  );
  const [dirty, setDirty] = useState(false);

  // Add mode only: chosen file, local preview URL and client-side validation.
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [clientFileError, setClientFileError] = useState<string | undefined>(
    undefined,
  );
  // Bumped after each successful upload to remount (clear) the file input.
  const [fileInputKey, setFileInputKey] = useState(0);

  // Release the blob URL whenever the preview changes or the form unmounts.
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Clear the add form after a successful upload/insert (adjusting state
  // during render when the action result changes — no effect needed).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (!isEdit && state.status === "success") {
      setStoragePath("");
      setAlt("");
      setSortOrder(String(nextSortOrder));
      setSelectedFile(null);
      setPreviewUrl(null);
      setClientFileError(undefined);
      setFileInputKey((key) => key + 1);
      setDirty(false);
    }
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty && !pending;
  const imageError = isEdit
    ? undefined
    : (clientFileError ?? fieldErrors?.image);
  const previewSrc = isEdit ? productImageUrl(storagePath) : previewUrl;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setDirty(true);
    setClientFileError(undefined);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (!file) return;

    const allowed = (
      PRODUCT_IMAGE_UPLOAD.acceptedTypes as readonly string[]
    ).includes(file.type);
    if (!allowed) {
      setClientFileError(
        "صيغة الصورة غير مدعومة. الصيغ المسموحة: PNG أو JPG أو WEBP أو AVIF.",
      );
      return;
    }
    if (file.size === 0) {
      setClientFileError("الملف المختار فارغ. يرجى اختيار صورة أخرى.");
      return;
    }
    if (file.size > PRODUCT_IMAGE_UPLOAD.maxBytes) {
      setClientFileError("حجم الصورة أكبر من المسموح (4 ميغابايت كحد أقصى).");
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setDirty(false);
    if (isEdit) return;

    if (clientFileError) {
      event.preventDefault();
      setDirty(true);
      return;
    }
    if (!selectedFile) {
      event.preventDefault();
      setDirty(true);
      setClientFileError(FILE_REQUIRED_MESSAGE);
    }
  }

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={handleSubmit}
      className="space-y-4"
    >
      <input type="hidden" name="product_id" value={productId} />
      {image ? <input type="hidden" name="image_id" value={image.id} /> : null}

      {showSuccess ? (
        <AdminAlert variant="success" className="py-2.5 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}
      {state.status === "error" ? (
        <AdminAlert variant="error" className="py-2.5 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {isEdit ? (
          <div className="sm:col-span-2">
            <label
              htmlFor={`image-path-${image?.id}`}
              className={adminLabelClass}
            >
              مسار الصورة داخل حاوية product-images
            </label>
            <input
              id={`image-path-${image?.id}`}
              name="storage_path"
              type="text"
              dir="ltr"
              required
              maxLength={300}
              placeholder="products/classic-tshirt-front.jpg"
              value={storagePath}
              onChange={(event) => {
                setStoragePath(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.storage_path ? true : undefined}
              aria-describedby={
                fieldErrors?.storage_path
                  ? `image-path-error-${image?.id}`
                  : `image-path-hint-${image?.id}`
              }
              className={cn(adminInputClass, "text-start")}
            />
            <AdminFieldError
              id={`image-path-error-${image?.id}`}
              message={fieldErrors?.storage_path}
            />
            <p
              id={`image-path-hint-${image?.id}`}
              className={adminHintClass}
            >
              مسار الكائن داخل حاوية product-images العامة (مثال:
              products/classic-tshirt-front.jpg). لتغيير الصورة نفسها يمكنك
              رفع صورة جديدة من نموذج «إضافة صورة جديدة» ثم حذف هذه الصورة.
            </p>
          </div>
        ) : (
          <div className="sm:col-span-2">
            <label htmlFor="image-new-file" className={adminLabelClass}>
              ملف الصورة
            </label>
            <input
              key={fileInputKey}
              id="image-new-file"
              name="image"
              type="file"
              accept={PRODUCT_IMAGE_UPLOAD.accept}
              required
              onChange={handleFileChange}
              aria-invalid={imageError ? true : undefined}
              aria-describedby={
                imageError ? "image-new-file-error" : "image-new-file-hint"
              }
              className="block w-full cursor-pointer rounded-xl border border-border bg-background p-1 text-sm text-muted-foreground transition-colors file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-foreground file:px-4 file:py-2 file:text-sm file:font-bold file:text-background hover:file:bg-foreground/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger"
            />
            <AdminFieldError
              id="image-new-file-error"
              message={imageError}
            />
            <p id="image-new-file-hint" className={adminHintClass}>
              الصيغ المدعومة: PNG أو JPG أو WEBP أو AVIF، بحد أقصى 4 ميغابايت.
              يُرفع الملف مباشرة إلى حاوية product-images ويُضاف إلى المنتج.
            </p>
          </div>
        )}

        <div>
          <label
            htmlFor={isEdit ? `image-alt-${image?.id}` : "image-new-alt"}
            className={adminLabelClass}
          >
            النص البديل (اختياري)
          </label>
          <input
            id={isEdit ? `image-alt-${image?.id}` : "image-new-alt"}
            name="alt"
            type="text"
            maxLength={160}
            placeholder="وصف الصورة لقارئات الشاشة ومحركات البحث"
            value={alt}
            onChange={(event) => {
              setAlt(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.alt ? true : undefined}
            aria-describedby={
              fieldErrors?.alt
                ? `image-alt-error-${image?.id ?? "new"}`
                : undefined
            }
            className={adminInputClass}
          />
          <AdminFieldError
            id={`image-alt-error-${image?.id ?? "new"}`}
            message={fieldErrors?.alt}
          />
        </div>

        <div>
          <label
            htmlFor={isEdit ? `image-sort-${image?.id}` : "image-new-sort"}
            className={adminLabelClass}
          >
            ترتيب العرض
          </label>
          <input
            id={isEdit ? `image-sort-${image?.id}` : "image-new-sort"}
            name="sort_order"
            type="text"
            dir="ltr"
            inputMode="numeric"
            maxLength={4}
            placeholder="0"
            value={sortOrder}
            onChange={(event) => {
              setSortOrder(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.sort_order ? true : undefined}
            aria-describedby={
              fieldErrors?.sort_order
                ? `image-sort-error-${image?.id ?? "new"}`
                : undefined
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id={`image-sort-error-${image?.id ?? "new"}`}
            message={fieldErrors?.sort_order}
          />
          <p className={adminHintClass}>
            الصورة ذات الرقم الأصغر تُستخدم كصورة رئيسية للمنتج في المتجر.
          </p>
        </div>

        {!isEdit ? (
          <div className="sm:col-span-2">
            <p className={adminLabelClass}>معاينة الصورة</p>
            {previewSrc && selectedFile ? (
              <div className="overflow-hidden rounded-xl border border-border bg-muted/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewSrc}
                  alt={alt.trim() || "معاينة الصورة المختارة"}
                  className="h-48 w-full object-contain"
                />
                <div className="flex items-center justify-between gap-3 border-t border-border bg-background px-3 py-2 text-[11px] text-muted-foreground">
                  <span dir="ltr" className="truncate text-start">
                    {selectedFile.name}
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {formatFileSize(selectedFile.size)}
                  </span>
                </div>
              </div>
            ) : (
              <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-5 text-center text-xs leading-6 text-muted-foreground">
                اختر ملف صورة من جهازك لعرض المعاينة قبل الرفع.
              </p>
            )}
          </div>
        ) : null}
      </div>

      <div className="flex justify-end">
        <AdminSubmitButton
          pending={pending}
          pendingLabel={isEdit ? "جارٍ الحفظ…" : "جارٍ رفع الصورة…"}
          variant={isEdit ? "outline" : "primary"}
          size="sm"
        >
          {isEdit ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Upload className="size-4" aria-hidden="true" />
          )}
          {isEdit ? "حفظ الصورة" : "رفع الصورة وإضافتها"}
        </AdminSubmitButton>
      </div>
    </form>
  );
}
