"use client";

import { useActionState, useState } from "react";
import { Save } from "lucide-react";
import { AdminAlert } from "@/components/admin/AdminAlert";
import { AdminFieldError } from "@/components/admin/AdminFieldError";
import { AdminSubmitButton } from "@/components/admin/AdminSubmitButton";
import { updateOrderAction } from "@/lib/admin/order-actions";
import {
  adminHintClass,
  adminInputClass,
  adminLabelClass,
  adminSelectClass,
  adminTextareaClass,
} from "@/lib/admin/styles";
import { IDLE_ADMIN_ACTION_STATE } from "@/lib/admin/types";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  PAYMENT_STATUSES,
  PAYMENT_STATUS_LABELS,
  type OrderStatus,
  type PaymentStatus,
} from "@/lib/orders/labels";
import { cn } from "@/lib/utils";

type OrderUpdateFormProps = {
  orderId: string;
  initialStatus: OrderStatus;
  initialPaymentStatus: PaymentStatus;
  initialAdminNotes: string;
  initialTrackingNumber: string;
};

/** Form for updating an order's fulfilment status, payment status, tracking and notes. */
export function OrderUpdateForm({
  orderId,
  initialStatus,
  initialPaymentStatus,
  initialAdminNotes,
  initialTrackingNumber,
}: OrderUpdateFormProps) {
  const [state, formAction, pending] = useActionState(
    updateOrderAction,
    IDLE_ADMIN_ACTION_STATE,
  );
  const [status, setStatus] = useState<OrderStatus>(initialStatus);
  const [paymentStatus, setPaymentStatus] =
    useState<PaymentStatus>(initialPaymentStatus);
  const [adminNotes, setAdminNotes] = useState(initialAdminNotes);
  const [trackingNumber, setTrackingNumber] = useState(initialTrackingNumber);
  const [edited, setEdited] = useState<Record<string, boolean>>({});

  const hasEdited = Object.keys(edited).length > 0;
  const fieldErrors = state.status === "error" ? state.fieldErrors : undefined;
  const statusError = edited.status ? undefined : fieldErrors?.status;
  const paymentError = edited.payment_status
    ? undefined
    : fieldErrors?.payment_status;
  const notesError = edited.admin_notes ? undefined : fieldErrors?.admin_notes;
  const trackingError = edited.tracking_number
    ? undefined
    : fieldErrors?.tracking_number;
  const showSuccess = state.status === "success" && !hasEdited;
  const showError = state.status === "error" && !hasEdited;

  return (
    <form
      action={formAction}
      noValidate
      onSubmit={() => setEdited({})}
      className="space-y-4"
    >
      <input type="hidden" name="order_id" value={orderId} />

      {showSuccess ? <AdminAlert variant="success">{state.message}</AdminAlert> : null}
      {showError ? <AdminAlert variant="error">{state.message}</AdminAlert> : null}

      <div>
        <label htmlFor="order-status" className={adminLabelClass}>
          حالة الطلب
        </label>
        <select
          id="order-status"
          name="status"
          value={status}
          onChange={(event) => {
            setStatus(event.target.value as OrderStatus);
            setEdited((previous) => ({ ...previous, status: true }));
          }}
          aria-invalid={statusError ? true : undefined}
          aria-describedby={statusError ? "order-status-error" : undefined}
          className={adminSelectClass}
        >
          {ORDER_STATUSES.map((value) => (
            <option key={value} value={value}>
              {ORDER_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        <AdminFieldError id="order-status-error" message={statusError} />
      </div>

      <div>
        <label htmlFor="order-payment-status" className={adminLabelClass}>
          حالة الدفع
        </label>
        <select
          id="order-payment-status"
          name="payment_status"
          value={paymentStatus}
          onChange={(event) => {
            setPaymentStatus(event.target.value as PaymentStatus);
            setEdited((previous) => ({ ...previous, payment_status: true }));
          }}
          aria-invalid={paymentError ? true : undefined}
          aria-describedby={
            paymentError ? "order-payment-status-error" : undefined
          }
          className={adminSelectClass}
        >
          {PAYMENT_STATUSES.map((value) => (
            <option key={value} value={value}>
              {PAYMENT_STATUS_LABELS[value]}
            </option>
          ))}
        </select>
        <AdminFieldError
          id="order-payment-status-error"
          message={paymentError}
        />
      </div>

      <div>
        <label htmlFor="order-tracking-number" className={adminLabelClass}>
          رقم الشحنة / التتبع
        </label>
        <input
          id="order-tracking-number"
          name="tracking_number"
          type="text"
          dir="ltr"
          maxLength={100}
          autoComplete="off"
          placeholder="مثال: SY-123456789"
          value={trackingNumber}
          onChange={(event) => {
            setTrackingNumber(event.target.value);
            setEdited((previous) => ({
              ...previous,
              tracking_number: true,
            }));
          }}
          aria-invalid={trackingError ? true : undefined}
          aria-describedby={
            trackingError
              ? "order-tracking-number-error"
              : "order-tracking-number-hint"
          }
          className={cn(adminInputClass, "text-start")}
        />
        <AdminFieldError
          id="order-tracking-number-error"
          message={trackingError}
        />
        <p id="order-tracking-number-hint" className={adminHintClass}>
          اختياري. يظهر لمديري المتجر وفي صفحة تتبّع الطلب للعميل بعد التحقق
          من رقم الطلب والهاتف.
        </p>
      </div>

      <div>
        <label htmlFor="order-admin-notes" className={adminLabelClass}>
          ملاحظات المدير
        </label>
        <textarea
          id="order-admin-notes"
          name="admin_notes"
          rows={4}
          maxLength={2000}
          placeholder="ملاحظات داخلية حول التجهيز أو الطباعة أو التوصيل…"
          value={adminNotes}
          onChange={(event) => {
            setAdminNotes(event.target.value);
            setEdited((previous) => ({ ...previous, admin_notes: true }));
          }}
          aria-invalid={notesError ? true : undefined}
          aria-describedby={
            notesError ? "order-admin-notes-error" : "order-admin-notes-hint"
          }
          className={cn(adminTextareaClass)}
        />
        <AdminFieldError id="order-admin-notes-error" message={notesError} />
        <p id="order-admin-notes-hint" className={adminHintClass}>
          ملاحظات داخلية تظهر لمديري المتجر فقط ولا يراها العميل.
        </p>
      </div>

      <AdminSubmitButton
        pending={pending}
        pendingLabel="جارٍ حفظ التحديثات…"
        className="w-full"
      >
        <Save className="size-4" aria-hidden="true" />
        حفظ التحديثات
      </AdminSubmitButton>
    </form>
  );
}
