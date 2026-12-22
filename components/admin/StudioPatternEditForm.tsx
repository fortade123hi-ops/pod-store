"use client";

import { useActionState, useState } from "react";
import { Save } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { updateStudioPatternAction } from "@/lib/admin/pattern-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import { cn } from "@/lib/utils";

export type StudioPatternEditable = {
  id: string;
  name: string;
  sort_order: number;
  is_active: boolean;
};

type StudioPatternEditFormProps = {
  pattern: StudioPatternEditable;
};

/** Inline edit form for one existing pattern (name, sort order, visibility). */
export function StudioPatternEditForm({ pattern }: StudioPatternEditFormProps) {
  const [state, formAction, pending] = useActionState(
    updateStudioPatternAction,
    IDLE_ADMIN_ACTION_STATE,
  );

  const [name, setName] = useState(pattern.name);
  const [sortOrder, setSortOrder] = useState(String(pattern.sort_order));
  const [isActive, setIsActive] = useState(pattern.is_active);
  const [dirty, setDirty] = useState(false);

  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const showSuccess = state.status === "success" && !dirty && !pending;

  function handleSubmit() {
    setDirty(false);
  }

  return (
    <form action={formAction} noValidate onSubmit={handleSubmit} className="space-y-3">
      <input type="hidden" name="pattern_id" value={pattern.id} />

      {showSuccess ? (
        <AdminAlert variant="success" className="py-2 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}
      {state.status === "error" ? (
        <AdminAlert variant="error" className="py-2 text-xs">
          {state.message}
        </AdminAlert>
      ) : null}

      <div>
        <label
          htmlFor={`pattern-name-${pattern.id}`}
          className={adminLabelClass}
        >
          اسم النقش
        </label>
        <input
          id={`pattern-name-${pattern.id}`}
          name="name"
          type="text"
          required
          maxLength={80}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setDirty(true);
          }}
          aria-invalid={fieldErrors?.name ? true : undefined}
          aria-describedby={
            fieldErrors?.name ? `pattern-name-error-${pattern.id}` : undefined
          }
          className={adminInputClass}
        />
        <AdminFieldError
          id={`pattern-name-error-${pattern.id}`}
          message={fieldErrors?.name}
        />
      </div>

      <div className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] items-end gap-3">
        <div>
          <label
            htmlFor={`pattern-sort-${pattern.id}`}
            className={adminLabelClass}
          >
            ترتيب العرض
          </label>
          <input
            id={`pattern-sort-${pattern.id}`}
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
                ? `pattern-sort-error-${pattern.id}`
                : `pattern-sort-hint-${pattern.id}`
            }
            className={cn(adminInputClass, "text-start")}
          />
          <AdminFieldError
            id={`pattern-sort-error-${pattern.id}`}
            message={fieldErrors?.sort_order}
          />
          <p id={`pattern-sort-hint-${pattern.id}`} className={adminHintClass}>
            الرقم الأصغر يظهر أولاً.
          </p>
        </div>

        <AdminSubmitButton
          pending={pending}
          pendingLabel="جارٍ الحفظ…"
          variant="outline"
          size="sm"
          className="mb-6"
        >
          <Save className="size-4" aria-hidden="true" />
          حفظ
        </AdminSubmitButton>
      </div>

      <label className="mt-3 flex cursor-pointer items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 py-2.5 text-sm font-bold text-foreground">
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
        ظاهر في استوديو التصميم
      </label>
    </form>
  );
}
