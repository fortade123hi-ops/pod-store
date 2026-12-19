"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";

/**
 * "Empty cart" control with an inline two-step confirmation (no browser
 * `confirm()` dialog). Mounted only while the cart has items, so the
 * confirmation state resets automatically when the cart becomes empty.
 */
export function ClearCartButton({ onClear }: { onClear: () => void }) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-danger/10 hover:text-danger"
      >
        <Trash2 className="size-3.5" aria-hidden="true" />
        تفريغ السلة
      </button>
    );
  }

  return (
    <div
      role="group"
      aria-label="تأكيد تفريغ السلة"
      className="inline-flex flex-wrap items-center justify-end gap-2 rounded-2xl border border-danger/30 bg-danger/5 px-3 py-1.5 text-xs font-semibold"
    >
      <span>هل تريد حذف كل القطع؟</span>
      <button
        type="button"
        onClick={() => {
          onClear();
          setConfirming(false);
        }}
        className="rounded-full bg-danger px-3 py-1.5 text-xs font-bold text-white transition-colors hover:bg-danger/90"
      >
        نعم، فرّغ السلة
      </button>
      <button
        type="button"
        onClick={() => setConfirming(false)}
        className="rounded-full px-2.5 py-1.5 text-xs font-semibold text-foreground transition-colors hover:bg-muted"
      >
        إلغاء
      </button>
    </div>
  );
}
