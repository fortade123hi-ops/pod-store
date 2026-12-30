"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { reportClientError } from "@/lib/observability/client";

/** Error boundary for the admin dashboard pages. */
export default function AdminError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[admin] page error:", error);
    reportClientError(error, "admin");
  }, [error]);

  return (
    <div className="rounded-2xl border border-danger/20 bg-card p-6 text-center shadow-sm sm:p-10">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-red-50 text-danger">
        <TriangleAlert className="size-7" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-xl font-extrabold text-foreground">
        تعذّر تحميل هذه الصفحة
      </h1>
      <p className="mx-auto mt-2 max-w-md text-sm leading-7 text-muted-foreground">
        حدث خطأ غير متوقع أثناء تحميل بيانات لوحة التحكم. حاول مرة أخرى، وإذا
        استمرت المشكلة تحقق من اتصال قاعدة البيانات.
      </p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          إعادة المحاولة
        </button>
        <Link
          href="/admin"
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          العودة إلى النظرة العامة
        </Link>
      </div>
    </div>
  );
}
