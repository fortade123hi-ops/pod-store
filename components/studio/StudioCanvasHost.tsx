"use client";

import { useEffect, useState, type ComponentType } from "react";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import type { StudioCanvasProps } from "@/components/studio/canvas-types";
import { buttonVariants } from "@/components/ui/button";

type CanvasComponent = ComponentType<StudioCanvasProps>;

/**
 * Client-only host for the Konva canvas.
 *
 * The canvas (and Konva) is loaded with a dynamic `import()` on the client
 * only. Loading, chunk-load failures and retries are handled explicitly so a
 * weak or interrupted mobile connection (common on iPhone/Safari) never
 * leaves the "جارٍ تجهيز لوحة التصميم…" placeholder spinning forever.
 */
export function StudioCanvasHost(props: StudioCanvasProps) {
  const [Canvas, setCanvas] = useState<CanvasComponent | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    import("@/components/studio/StudioCanvas")
      .then((mod) => {
        if (active) setCanvas(() => mod.StudioCanvas);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  if (failed) {
    return (
      <div
        role="alert"
        className="grid aspect-[5/6] w-full place-items-center rounded-3xl border border-danger/25 bg-danger/5 p-6 text-center"
      >
        <div className="max-w-sm space-y-3">
          <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-background text-danger shadow-sm">
            <TriangleAlert className="size-6" aria-hidden="true" />
          </span>
          <p className="text-sm font-bold text-foreground">
            تعذّر تحميل لوحة التصميم
          </p>
          <p className="text-xs leading-6 text-muted-foreground">
            قد يكون الاتصال ضعيفاً أو انقطع أثناء تحميل الاستوديو. تحقّق من
            اتصالك بالإنترنت ثم أعد المحاولة.
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setFailed(false);
                setAttempt((value) => value + 1);
              }}
              className={buttonVariants({ size: "sm" })}
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              إعادة المحاولة
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              إعادة تحميل الصفحة
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!Canvas) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="grid aspect-[5/6] w-full place-items-center rounded-3xl bg-muted text-sm font-semibold text-muted-foreground"
      >
        <span className="flex flex-col items-center gap-2">
          <Loader2 className="size-5 animate-spin text-brand" aria-hidden="true" />
          جارٍ تجهيز لوحة التصميم…
        </span>
      </div>
    );
  }

  return <Canvas {...props} />;
}
