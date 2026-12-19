"use client";

import { useActionState, useState } from "react";
import { Save, Trash2 } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { saveVariantsAction } from "@/lib/admin/product-actions";
import { centsToUsdInput } from "@/lib/admin/format";
import { adminCheckboxClass, adminInputClass } from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { SIZE_ORDER } from "@/lib/catalog/constants";
import type { ApparelSize } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";

export type VariantRow = {
  id: string;
  color_id: string;
  size: ApparelSize;
  sku: string | null;
  price_override: number | null;
  stock_quantity: number;
  is_active: boolean;
  created_at: string;
};

export type VariantColor = {
  id: string;
  name: string;
  hex_code: string;
  sort_order: number;
  is_active: boolean;
};

type VariantsTableProps = {
  productId: string;
  colors: VariantColor[];
  variants: VariantRow[];
  /** Base price in USD input format ("15.00") for placeholders. */
  basePriceLabel: string;
};

const SIZE_INDEX = new Map<string, number>(
  SIZE_ORDER.map((size, index) => [size, index]),
);

/**
 * Bulk editor for a product's variants: stock, optional price override, SKU
 * and active flag per colour/size row, plus a "remove" checkbox per row.
 */
export function VariantsTable({
  productId,
  colors,
  variants,
  basePriceLabel,
}: VariantsTableProps) {
  const [state, formAction, pending] = useActionState(
    saveVariantsAction,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [removed, setRemoved] = useState<Record<string, boolean>>({});
  const [dirty, setDirty] = useState(false);

  const colorIndex = new Map(colors.map((color, index) => [color.id, index]));
  const colorById = new Map(colors.map((color) => [color.id, color]));
  const sorted = [...variants].sort((a, b) => {
    const colorDiff =
      (colorIndex.get(a.color_id) ?? 999) - (colorIndex.get(b.color_id) ?? 999);
    if (colorDiff !== 0) return colorDiff;
    const sizeDiff =
      (SIZE_INDEX.get(a.size) ?? 999) - (SIZE_INDEX.get(b.size) ?? 999);
    if (sizeDiff !== 0) return sizeDiff;
    return a.created_at.localeCompare(b.created_at);
  });

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty;

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setDirty(false)}
      className="space-y-4"
    >
      <input type="hidden" name="product_id" value={productId} />

      {showSuccess ? (
        <AdminAlert variant="success">{state.message}</AdminAlert>
      ) : null}
      {state.status === "error" ? (
        <AdminAlert variant="error">{state.message}</AdminAlert>
      ) : null}

      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <table className="w-full min-w-[760px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border text-xs text-muted-foreground">
              <th className="px-2 py-2.5 text-start font-bold">اللون</th>
              <th className="px-2 py-2.5 text-start font-bold">المقاس</th>
              <th className="px-2 py-2.5 text-start font-bold">رمز SKU</th>
              <th className="px-2 py-2.5 text-start font-bold">
                سعر خاص (اختياري)
              </th>
              <th className="px-2 py-2.5 text-start font-bold">المخزون</th>
              <th className="px-2 py-2.5 text-center font-bold">نشط</th>
              <th className="px-2 py-2.5 text-center font-bold">حذف</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((variant) => {
              const color = colorById.get(variant.color_id);
              const isRemoved = Boolean(removed[variant.id]);
              const stockError = fieldErrors?.[`stock_${variant.id}`];
              const priceError = fieldErrors?.[`price_${variant.id}`];
              const skuError = fieldErrors?.[`sku_${variant.id}`];
              return (
                <tr
                  key={variant.id}
                  className={cn(
                    "border-b border-border/70 align-top transition-colors last:border-b-0",
                    isRemoved ? "bg-red-50/50" : "hover:bg-muted/20",
                  )}
                >
                  <td className="px-2 py-3">
                    <span className="flex items-center gap-2 font-bold text-foreground">
                      <span
                        aria-hidden="true"
                        className="size-5 shrink-0 rounded-full border border-border shadow-inner"
                        style={{ backgroundColor: color?.hex_code ?? "#A1A1AA" }}
                      />
                      <span className={cn(isRemoved && "line-through opacity-60")}>
                        {color?.name ?? "—"}
                      </span>
                    </span>
                  </td>
                  <td className="px-2 py-3">
                    <span
                      className={cn(
                        "inline-flex min-w-10 items-center justify-center rounded-lg border border-border bg-muted/50 px-2 py-1 text-xs font-extrabold text-foreground",
                        isRemoved && "line-through opacity-60",
                      )}
                    >
                      {variant.size}
                    </span>
                  </td>
                  <td className="px-2 py-3">
                    <label className="sr-only" htmlFor={`sku_${variant.id}`}>
                      رمز SKU لمتغير {color?.name ?? ""} مقاس {variant.size}
                    </label>
                    <input
                      id={`sku_${variant.id}`}
                      name={`sku_${variant.id}`}
                      type="text"
                      dir="ltr"
                      maxLength={64}
                      defaultValue={variant.sku ?? ""}
                      disabled={isRemoved}
                      placeholder="TSHIRT-BLK-M"
                      onChange={() => setDirty(true)}
                      aria-invalid={skuError ? true : undefined}
                      aria-describedby={
                        skuError ? `sku-${variant.id}-error` : undefined
                      }
                      className={cn(
                        adminInputClass,
                        "h-10 w-36 text-start text-xs",
                      )}
                    />
                    {skuError ? (
                      <p
                        id={`sku-${variant.id}-error`}
                        role="alert"
                        className="mt-1 max-w-40 text-[11px] font-semibold leading-5 text-danger"
                      >
                        {skuError}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-2 py-3">
                    <label className="sr-only" htmlFor={`price_${variant.id}`}>
                      سعر خاص بالدولار لمتغير {color?.name ?? ""} مقاس{" "}
                      {variant.size}
                    </label>
                    <div className="relative w-28">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute start-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-muted-foreground"
                      >
                        $
                      </span>
                      <input
                        id={`price_${variant.id}`}
                        name={`price_${variant.id}`}
                        type="text"
                        dir="ltr"
                        inputMode="decimal"
                        maxLength={10}
                        defaultValue={centsToUsdInput(variant.price_override)}
                        disabled={isRemoved}
                        placeholder={basePriceLabel}
                        onChange={() => setDirty(true)}
                        aria-invalid={priceError ? true : undefined}
                        aria-describedby={
                          priceError ? `price-${variant.id}-error` : undefined
                        }
                        className={cn(
                          adminInputClass,
                          "h-10 ps-6 text-start text-xs tabular-nums",
                        )}
                      />
                    </div>
                    {priceError ? (
                      <p
                        id={`price-${variant.id}-error`}
                        role="alert"
                        className="mt-1 max-w-36 text-[11px] font-semibold leading-5 text-danger"
                      >
                        {priceError}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-2 py-3">
                    <label className="sr-only" htmlFor={`stock_${variant.id}`}>
                      كمية المخزون لمتغير {color?.name ?? ""} مقاس {variant.size}
                    </label>
                    <input
                      id={`stock_${variant.id}`}
                      name={`stock_${variant.id}`}
                      type="number"
                      dir="ltr"
                      inputMode="numeric"
                      min={0}
                      max={1_000_000}
                      step={1}
                      required
                      defaultValue={variant.stock_quantity}
                      disabled={isRemoved}
                      onChange={() => setDirty(true)}
                      aria-invalid={stockError ? true : undefined}
                      aria-describedby={
                        stockError ? `stock-${variant.id}-error` : undefined
                      }
                      className={cn(
                        adminInputClass,
                        "h-10 w-24 text-start tabular-nums",
                        !stockError &&
                          variant.stock_quantity <= 5 &&
                          "border-amber-300 bg-amber-50/60",
                      )}
                    />
                    {stockError ? (
                      <p
                        id={`stock-${variant.id}-error`}
                        role="alert"
                        className="mt-1 max-w-36 text-[11px] font-semibold leading-5 text-danger"
                      >
                        {stockError}
                      </p>
                    ) : variant.stock_quantity <= 0 ? (
                      <p className="mt-1 text-[11px] font-bold text-danger">
                        نفد المخزون
                      </p>
                    ) : variant.stock_quantity <= 5 ? (
                      <p className="mt-1 text-[11px] font-bold text-amber-700">
                        مخزون منخفض
                      </p>
                    ) : null}
                  </td>
                  <td className="px-2 py-3 text-center">
                    <label className="inline-flex cursor-pointer flex-col items-center gap-1">
                      <input
                        type="checkbox"
                        name={`active_${variant.id}`}
                        defaultChecked={variant.is_active}
                        disabled={isRemoved}
                        onChange={() => setDirty(true)}
                        className={adminCheckboxClass}
                      />
                      <span className="sr-only">
                        متغير {color?.name ?? ""} مقاس {variant.size} نشط
                      </span>
                    </label>
                  </td>
                  <td className="px-2 py-3 text-center">
                    <label className="inline-flex cursor-pointer flex-col items-center gap-1">
                      <input
                        type="checkbox"
                        name={`remove_${variant.id}`}
                        checked={isRemoved}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setRemoved((previous) => ({
                            ...previous,
                            [variant.id]: checked,
                          }));
                          setDirty(true);
                        }}
                        className={cn(
                          adminCheckboxClass,
                          "accent-danger",
                        )}
                      />
                      <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-danger">
                        <Trash2 className="size-3" aria-hidden="true" />
                        حذف
                      </span>
                    </label>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <p className="text-xs leading-6 text-muted-foreground">
          حدّد «حذف» لإزالة متغير عند الحفظ. اترك السعر الخاص فارغاً لاستخدام
          السعر الأساسي للمنتج.
        </p>
        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ حفظ المتغيرات…"
        >
          <Save className="size-4" aria-hidden="true" />
          حفظ المتغيرات والمخزون
        </AdminSubmitButton>
      </div>
    </form>
  );
}
