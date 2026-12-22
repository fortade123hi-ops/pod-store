"use client";

import {
  useActionState,
  useEffect,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { ImagePlus, Upload } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { uploadStudioPatternAction } from "@/lib/admin/pattern-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { STUDIO_PATTERN_UPLOAD } from "@/lib/admin/validation";
import { cn } from "@/lib/utils";

type StudioPatternUploadFormProps = {
  nextSortOrder?: number;
};

const FILE_REQUIRED_MESSAGE = "يرجى اختيار ملف صورة للنقش.";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} بايت`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} كيلوبايت`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ميغابايت`;
}

/**
 * Add form for a ready-made Studio pattern: picks a PNG/JPG image, previews it
 * and uploads it straight to the public `studio-patterns` bucket through
 * `uploadStudioPatternAction` (the server generates the object path).
 */
export function StudioPatternUploadForm({
  nextSortOrder = 0,
}: StudioPatternUploadFormProps) {
  const [state, formAction, pending] = useActionState(
    uploadStudioPatternAction,
    IDLE_ADMIN_ACTION_STATE,
  );

  const [name, setName] = useState("");
  const [sortOrder, setSortOrder] = useState(String(nextSortOrder));
  const [isActive, setIsActive] = useState(true);
  const [dirty, setDirty] = useState(false);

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

  // Clear the form after a successful upload (adjusting state during render
  // when the action result changes — no effect needed).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (state.status === "success") {
      setName("");
      setSortOrder(String(nextSortOrder));
      setIsActive(true);
      setSelectedFile(null);
      setPreviewUrl(null);
      setClientFileError(undefined);
      setFileInputKey((key) => key + 1);
      setDirty(false);
    }
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty && !pending;
  const imageError = clientFileError ?? fieldErrors?.image;

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setDirty(true);
    setClientFileError(undefined);
    setSelectedFile(null);
    setPreviewUrl(null);
    if (!file) return;

    const allowed = (
      STUDIO_PATTERN_UPLOAD.acceptedTypes as readonly string[]
    ).includes(file.type);
    if (!allowed) {
      setClientFileError(
        "صيغة الصورة غير مدعومة. الصيغ المسموحة: PNG أو JPG فقط.",
      );
      return;
    }
    if (file.size === 0) {
      setClientFileError("الملف المختار فارغ. يرجى اختيار صورة أخرى.");
      return;
    }
    if (file.size > STUDIO_PATTERN_UPLOAD.maxBytes) {
      setClientFileError("حجم الصورة أكبر من المسموح (4 ميغابايت كحد أقصى).");
      return;
    }

    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    setDirty(false);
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

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_240px]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="pattern-new-name" className={adminLabelClass}>
              اسم النقش
            </label>
            <input
              id="pattern-new-name"
              name="name"
              type="text"
              required
              maxLength={80}
              placeholder="مثال: نقشة نجمة، شعار جاهز، إطار دائري…"
              value={name}
              onChange={(event) => {
                setName(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.name ? true : undefined}
              aria-describedby={
                fieldErrors?.name ? "pattern-new-name-error" : undefined
              }
              className={adminInputClass}
            />
            <AdminFieldError
              id="pattern-new-name-error"
              message={fieldErrors?.name}
            />
          </div>

          <div>
            <label htmlFor="pattern-new-sort" className={adminLabelClass}>
              ترتيب العرض
            </label>
            <input
              id="pattern-new-sort"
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
                  ? "pattern-new-sort-error"
                  : "pattern-new-sort-hint"
              }
              className={cn(adminInputClass, "text-start")}
            />
            <AdminFieldError
              id="pattern-new-sort-error"
              message={fieldErrors?.sort_order}
            />
            <p id="pattern-new-sort-hint" className={adminHintClass}>
              الرقم الأصغر يظهر أولاً في لوحة النقشات داخل الاستوديو.
            </p>
          </div>

          <div className="flex items-end">
            <label className="flex h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 text-sm font-bold text-foreground shadow-sm">
              <input
                type="checkbox"
                name="is_active"
                checked={isActive}
                onChange={(event) => {
                  setIsActive(event.target.checked);
                  setDirty(true);
                }}
                className="size-4.5 shrink-0 rounded border border-input accent-brand"
              />
              إظهاره في استوديو التصميم
            </label>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="pattern-new-file" className={adminLabelClass}>
              ملف صورة النقش
            </label>
            <input
              key={fileInputKey}
              id="pattern-new-file"
              name="image"
              type="file"
              accept={STUDIO_PATTERN_UPLOAD.accept}
              required
              onChange={handleFileChange}
              aria-invalid={imageError ? true : undefined}
              aria-describedby={
                imageError ? "pattern-new-file-error" : "pattern-new-file-hint"
              }
              className="block w-full cursor-pointer rounded-xl border border-border bg-background p-1 text-sm text-muted-foreground transition-colors file:me-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-foreground file:px-4 file:py-2 file:text-sm file:font-bold file:text-background hover:file:bg-foreground/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand aria-invalid:border-danger"
            />
            <AdminFieldError
              id="pattern-new-file-error"
              message={imageError}
            />
            <p id="pattern-new-file-hint" className={adminHintClass}>
              الصيغ المدعومة: PNG أو JPG فقط، بحد أقصى 4 ميغابايت. يُفضَّل أن
              تكون الصورة بخلفية شفافة PNG وبأعلى دقة متاحة لضمان جودة الطباعة.
            </p>
          </div>
        </div>

        <div>
          <p className={adminLabelClass}>معاينة النقش</p>
          {previewUrl && selectedFile ? (
            <div className="overflow-hidden rounded-xl border border-border bg-muted/40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt={name.trim() || "معاينة النقش المختار"}
                className="aspect-square w-full object-contain p-2"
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
            <div className="grid aspect-square w-full place-items-center rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center text-xs leading-6 text-muted-foreground">
              <span>
                <ImagePlus
                  className="mx-auto mb-1.5 size-6 text-muted-foreground/70"
                  aria-hidden="true"
                />
                اختر صورة PNG أو JPG لعرض المعاينة قبل الرفع.
              </span>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end">
        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ رفع النقش…"
          size="sm"
        >
          <Upload className="size-4" aria-hidden="true" />
          رفع النقش وإضافته
        </AdminSubmitButton>
      </div>
    </form>
  );
}
