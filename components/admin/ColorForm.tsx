"use client";

import { useActionState, useState } from "react";
import { Check, Palette, Plus, Save } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { saveColorAction } from "@/lib/admin/product-actions";
import {
  adminCheckboxClass,
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { normalizeHex, contrastColor } from "@/lib/color";
import { cn } from "@/lib/utils";

export type ColorFormInitial = {
  id: string;
  name: string;
  hex_code: string;
  image_path: string | null;
  sort_order: number;
  is_active: boolean;
};

type ColorFormProps = {
  productId: string;
  /** Existing colour to edit; omit to render the "add colour" form. */
  color?: ColorFormInitial;
  /** Suggested sort order for a new colour. */
  nextSortOrder?: number;
};

/** Add/edit form for a single product colour (name, hex, image path, order). */
export function ColorForm({ productId, color, nextSortOrder = 0 }: ColorFormProps) {
  const isEdit = Boolean(color);
  const [state, formAction, pending] = useActionState(
    saveColorAction,
    IDLE_ADMIN_ACTION_STATE,
  );

  const [name, setName] = useState(color?.name ?? "");
  const [hex, setHex] = useState(color?.hex_code ?? "#1F2937");
  const [imagePath, setImagePath] = useState(color?.image_path ?? "");
  const [sortOrder, setSortOrder] = useState(
    String(color?.sort_order ?? nextSortOrder),
  );
  const [isActive, setIsActive] = useState(color?.is_active ?? true);
  const [dirty, setDirty] = useState(false);

  // Clear the add form after a successful insert (adjusting state during
  // render when the action result changes — no effect needed).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (!isEdit && state.status === "success") {
      setName("");
      setHex("#1F2937");
      setImagePath("");
      setSortOrder(String(nextSortOrder));
      setIsActive(true);
      setDirty(false);
    }
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty;
  const validHex = normalizeHex(hex);
  const swatchColor = validHex ?? "#E4E4E7";

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setDirty(false)}
      className="space-y-4"
    >
      <input type="hidden" name="product_id" value={productId} />
      {color ? (
        <input type="hidden" name="color_id" value={color.id} />
      ) : null}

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
        <div>
          <label
            htmlFor={isEdit ? `color-name-${color?.id}` : "color-new-name"}
            className={adminLabelClass}
          >
            اسم اللون
          </label>
          <input
            id={isEdit ? `color-name-${color?.id}` : "color-new-name"}
            name="name"
            type="text"
            required
            maxLength={40}
            placeholder="مثال: أسود"
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.name ? true : undefined}
            aria-describedby={
              fieldErrors?.name
                ? `color-name-error-${color?.id ?? "new"}`
                : undefined
            }
            className={adminInputClass}
          />
          <AdminFieldError
            id={`color-name-error-${color?.id ?? "new"}`}
            message={fieldErrors?.name}
          />
        </div>

        <div>
          <label
            htmlFor={isEdit ? `color-hex-${color?.id}` : "color-new-hex"}
            className={adminLabelClass}
          >
            كود اللون (Hex)
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 grid size-6 -translate-y-1/2 place-items-center rounded-full border border-border shadow-inner"
              style={{ backgroundColor: swatchColor }}
            >
              <Check
                className="size-3.5"
                style={{
                  color: validHex ? contrastColor(validHex) : "transparent",
                }}
              />
            </span>
            <input
              id={isEdit ? `color-hex-${color?.id}` : "color-new-hex"}
              name="hex_code"
              type="text"
              dir="ltr"
              required
              maxLength={7}
              placeholder="#000000"
              value={hex}
              onChange={(event) => {
                setHex(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.hex_code ? true : undefined}
              aria-describedby={
                fieldErrors?.hex_code
                  ? `color-hex-error-${color?.id ?? "new"}`
                  : undefined
              }
              className={cn(adminInputClass, "ps-12 text-start font-mono")}
            />
          </div>
          <AdminFieldError
            id={`color-hex-error-${color?.id ?? "new"}`}
            message={fieldErrors?.hex_code}
          />
        </div>

        <div>
          <label
            htmlFor={isEdit ? `color-image-${color?.id}` : "color-new-image"}
            className={adminLabelClass}
          >
            مسار صورة اللون (اختياري)
          </label>
          <input
            id={isEdit ? `color-image-${color?.id}` : "color-new-image"}
            name="image_path"
            type="text"
            dir="ltr"
            maxLength={300}
            placeholder="products/tshirt-black.jpg"
            value={imagePath}
            onChange={(event) => {
              setImagePath(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.image_path ? true : undefined}
            aria-describedby={
              fieldErrors?.image_path
                ? `color-image-error-${color?.id ?? "new"}`
                : undefined
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id={`color-image-error-${color?.id ?? "new"}`}
            message={fieldErrors?.image_path}
          />
        </div>

        <div>
          <label
            htmlFor={isEdit ? `color-sort-${color?.id}` : "color-new-sort"}
            className={adminLabelClass}
          >
            ترتيب العرض
          </label>
          <input
            id={isEdit ? `color-sort-${color?.id}` : "color-new-sort"}
            name="sort_order"
            type="text"
            inputMode="numeric"
            dir="ltr"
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
                ? `color-sort-error-${color?.id ?? "new"}`
                : undefined
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id={`color-sort-error-${color?.id ?? "new"}`}
            message={fieldErrors?.sort_order}
          />
          <p className={adminHintClass}>
            الأرقام الأصغر تظهر أولاً في المتجر (0–9999).
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-bold text-foreground">
          <input
            type="checkbox"
            name="is_active"
            checked={isActive}
            onChange={(event) => {
              setIsActive(event.target.checked);
              setDirty(true);
            }}
            className={adminCheckboxClass}
          />
          اللون متاح للاختيار
        </label>

        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ الحفظ…"
          variant={isEdit ? "outline" : "primary"}
          size="sm"
        >
          {isEdit ? (
            <Save className="size-4" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          {isEdit ? "حفظ اللون" : "إضافة اللون"}
        </AdminSubmitButton>
      </div>

      {!isEdit ? (
        <p className="flex items-start gap-2 text-xs leading-5 text-muted-foreground">
          <Palette className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden="true" />
          أضف الألوان أولاً، ثم أضف لكل لون مقاساته وكميات مخزونه من قسم
          المتغيرات أدناه.
        </p>
      ) : null}
    </form>
  );
}
