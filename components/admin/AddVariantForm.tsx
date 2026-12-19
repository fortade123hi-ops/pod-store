"use client";

import { useActionState, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import type { VariantColor } from "@/components/admin/VariantsTable";
import { addVariantAction } from "@/lib/admin/product-actions";
import {
  adminCheckboxClass,
  adminHintClass,
  adminInputClass,
  adminLabelClass,
  adminSelectClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { SIZE_ORDER } from "@/lib/catalog/constants";
import type { ApparelSize } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

type AddVariantFormProps = {
  productId: string;
  colors: VariantColor[];
  basePriceLabel: string;
};

/** Compact form to append one colour + size variant to a product. */
export function AddVariantForm({
  productId,
  colors,
  basePriceLabel,
}: AddVariantFormProps) {
  const [state, formAction, pending] = useActionState(
    addVariantAction,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [colorId, setColorId] = useState(colors[0]?.id ?? "");
  const [size, setSize] = useState<ApparelSize>("M");
  const [stock, setStock] = useState("0");
  const [priceOverride, setPriceOverride] = useState("");
  const [sku, setSku] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [dirty, setDirty] = useState(false);

  // Keep the selected colour valid if colours are added/removed above.
  const effectiveColorId = colors.some((color) => color.id === colorId)
    ? colorId
    : (colors[0]?.id ?? "");

  // Clear the add form after a successful insert (adjusting state during
  // render when the action result changes — no effect needed).
  const [handledState, setHandledState] = useState(state);
  if (state !== handledState) {
    setHandledState(state);
    if (state.status === "success") {
      setStock("0");
      setPriceOverride("");
      setSku("");
      setIsActive(true);
      setDirty(false);
    }
  }

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty;

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setDirty(false)}
      className="rounded-2xl border border-dashed border-border bg-muted/20 p-4"
    >
      <input type="hidden" name="product_id" value={productId} />

      <h3 className="flex items-center gap-2 text-sm font-extrabold text-foreground">
        <Plus className="size-4 text-brand" aria-hidden="true" />
        إضافة متغير جديد (لون + مقاس)
      </h3>

      {showSuccess ? (
        <AdminAlert variant="success" className="mt-3 py-2.5 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}
      {state.status === "error" ? (
        <AdminAlert variant="error" className="mt-3 py-2.5 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <div>
          <label htmlFor="new-variant-color" className={adminLabelClass}>
            اللون
          </label>
          <div className="relative">
            <select
              id="new-variant-color"
              name="color_id"
              value={effectiveColorId}
              onChange={(event) => {
                setColorId(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.color_id ? true : undefined}
              aria-describedby={
                fieldErrors?.color_id ? "new-variant-color-error" : undefined
              }
              className={adminSelectClass}
            >
              {colors.map((color) => (
                <option key={color.id} value={color.id}>
                  {color.name}
                  {color.is_active ? "" : " (غير نشط)"}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          <AdminFieldError
            id="new-variant-color-error"
            message={fieldErrors?.color_id}
          />
        </div>

        <div>
          <label htmlFor="new-variant-size" className={adminLabelClass}>
            المقاس
          </label>
          <div className="relative">
            <select
              id="new-variant-size"
              name="size"
              value={size}
              onChange={(event) => {
                setSize(event.target.value as ApparelSize);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.size ? true : undefined}
              aria-describedby={
                fieldErrors?.size ? "new-variant-size-error" : undefined
              }
              className={adminSelectClass}
            >
              {SIZE_ORDER.map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
          </div>
          <AdminFieldError
            id="new-variant-size-error"
            message={fieldErrors?.size}
          />
        </div>

        <div>
          <label htmlFor="new-variant-stock" className={adminLabelClass}>
            كمية المخزون
          </label>
          <input
            id="new-variant-stock"
            name="stock_quantity"
            type="number"
            dir="ltr"
            inputMode="numeric"
            min={0}
            max={1_000_000}
            step={1}
            required
            value={stock}
            onChange={(event) => {
              setStock(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.stock_quantity ? true : undefined}
            aria-describedby={
              fieldErrors?.stock_quantity
                ? "new-variant-stock-error"
                : undefined
            }
            className={cn(adminInputClass, "text-start tabular-nums")}
          />
          <AdminFieldError
            id="new-variant-stock-error"
            message={fieldErrors?.stock_quantity}
          />
        </div>

        <div>
          <label htmlFor="new-variant-price" className={adminLabelClass}>
            سعر خاص بالدولار (اختياري)
          </label>
          <div className="relative">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-muted-foreground"
            >
              $
            </span>
            <input
              id="new-variant-price"
              name="price_override"
              type="text"
              dir="ltr"
              inputMode="decimal"
              maxLength={10}
              placeholder={basePriceLabel}
              value={priceOverride}
              onChange={(event) => {
                setPriceOverride(event.target.value);
                setDirty(true);
              }}
              aria-invalid={fieldErrors?.price_override ? true : undefined}
              aria-describedby={
                fieldErrors?.price_override
                  ? "new-variant-price-error"
                  : undefined
              }
              className={cn(adminInputClass, "ps-8 text-start")}
            />
          </div>
          <AdminFieldError
            id="new-variant-price-error"
            message={fieldErrors?.price_override}
          />
        </div>

        <div>
          <label htmlFor="new-variant-sku" className={adminLabelClass}>
            رمز SKU (اختياري)
          </label>
          <input
            id="new-variant-sku"
            name="sku"
            type="text"
            dir="ltr"
            maxLength={64}
            placeholder="TSHIRT-BLK-M"
            value={sku}
            onChange={(event) => {
              setSku(event.target.value);
              setDirty(true);
            }}
            aria-invalid={fieldErrors?.sku ? true : undefined}
            aria-describedby={
              fieldErrors?.sku ? "new-variant-sku-error" : undefined
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id="new-variant-sku-error"
            message={fieldErrors?.sku}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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
          المتغير نشط ومتاح للبيع
        </label>
        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ الإضافة…"
          variant="primary"
          size="sm"
        >
          <Plus className="size-4" aria-hidden="true" />
          إضافة المتغير
        </AdminSubmitButton>
      </div>
      <p id="new-variant-hint" className={adminHintClass}>
        لا يمكن تكرار اللون والمقاس نفسهما مرتين. رمز SKU يجب أن يكون فريداً بين
        جميع المتغيرات.
      </p>
    </form>
  );
}
