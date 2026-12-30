"use client";

import Link from "next/link";
import { useEffect } from "react";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { reportClientError } from "@/lib/observability/client";

/**
 * Error boundary for storefront and other routes rendered inside the root
 * layout. Reports the error (best-effort) and lets the visitor retry.
 */
export default function RootError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error("[error-boundary]", error);
    reportClientError(error, "storefront");
  }, [error]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col items-center px-4 py-24 text-center sm:py-32">
      <span
        aria-hidden="true"
        className="grid size-14 place-items-center rounded-2xl bg-red-50 text-danger"
      >
        <TriangleAlert className="size-7" />
      </span>
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
        حدث خطأ غير متوقع
      </h1>
      <p className="mt-3 max-w-md text-sm leading-8 text-muted-foreground">
        تعذّر تحميل هذه الصفحة مؤقتاً. حاول إعادة المحاولة، وإذا استمرت المشكلة
        يمكنك العودة إلى الصفحة الرئيسية ومتابعة التسوق.
      </p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => retry()}
          className={buttonVariants({ variant: "primary", size: "md" })}
        >
          <RotateCcw className="size-4" aria-hidden="true" />
          إعادة المحاولة
        </button>
        <Link
          href="/"
          className={buttonVariants({ variant: "outline", size: "md" })}
        >
          العودة إلى الرئيسية
        </Link>
      </div>
    </div>
  );
}
