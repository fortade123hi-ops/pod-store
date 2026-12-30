"use client";

import { useEffect, useRef, useState, type ComponentType } from "react";
import { Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import type { StudioCanvasProps } from "@/components/studio/canvas-types";
import { buttonVariants } from "@/components/ui/button";

type CanvasComponent = ComponentType<StudioCanvasProps>;
type StudioCanvasHostProps = StudioCanvasProps & {
  /**
   * Load the canvas immediately, regardless of viewport position. Set when the
   * visitor has already started a design (layers, selection, download, submit)
   * or opened a panel that needs the live preview.
   */
  eager?: boolean;
};

/**
 * Client-only host for the Konva canvas.
 *
 * The canvas (and Konva) is loaded with a dynamic `import()` on the client
 * only, and only once the preview is about to enter the viewport or the
 * visitor interacts with it. That keeps Konva's ~100 KB of JavaScript off the
 * critical path on mobile, where the editor sits below the studio intro.
 * Loading, chunk-load failures and retries are handled explicitly so a weak
 * or interrupted mobile connection never leaves the "جارٍ تجهيز لوحة التصميم…"
 * placeholder spinning forever.
 */
export function StudioCanvasHost({
  eager = false,
  ...props
}: StudioCanvasHostProps) {
  const [Canvas, setCanvas] = useState<CanvasComponent | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // Latches to true the first time the preview is near the viewport or the
  // visitor interacts with it. `eager` short-circuits it for active designs.
  const [started, setStarted] = useState(false);
  const placeholderRef = useRef<HTMLDivElement | null>(null);
  const loadRequestedRef = useRef(false);
  const shouldLoad = eager || started;

  // Wait until the preview is near/inside the viewport before downloading
  // Konva; a small scroll towards it starts the load before it is on screen.
  useEffect(() => {
    if (started) return;
    const node = placeholderRef.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      const timer = window.setTimeout(() => setStarted(true), 0);
      return () => window.clearTimeout(timer);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -25% 0px", threshold: 0.01 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [started]);

  useEffect(() => {
    if (shouldLoad) loadRequestedRef.current = true;
    if (!loadRequestedRef.current) return;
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
  }, [shouldLoad, attempt]);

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
        ref={placeholderRef}
        onPointerDown={() => setStarted(true)}
        className="grid aspect-[5/6] w-full place-items-center rounded-3xl bg-muted text-sm font-semibold text-muted-foreground"
      >
        <span
          role="status"
          aria-live="polite"
          className="flex flex-col items-center gap-2"
        >
          <Loader2
            className="size-5 animate-spin text-brand"
            aria-hidden="true"
          />
          جارٍ تجهيز لوحة التصميم…
        </span>
      </div>
    );
  }

  return <Canvas {...props} />;
}
