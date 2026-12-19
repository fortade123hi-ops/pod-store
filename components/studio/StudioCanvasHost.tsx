"use client";

import dynamic from "next/dynamic";
import type { StudioCanvasProps } from "@/components/studio/canvas-types";

/**
 * Client-only host for the Konva canvas. `ssr: false` is only allowed from a
 * Client Component (Next 16), so the workspace renders this wrapper instead of
 * importing `StudioCanvas` (and Konva) directly.
 */
const StudioCanvasDynamic = dynamic(
  () =>
    import("@/components/studio/StudioCanvas").then((mod) => mod.StudioCanvas),
  {
    ssr: false,
    loading: () => (
      <div
        role="status"
        aria-live="polite"
        className="grid aspect-[5/6] w-full place-items-center rounded-3xl bg-muted text-sm font-semibold text-muted-foreground"
      >
        جارٍ تجهيز لوحة التصميم…
      </div>
    ),
  },
);

export function StudioCanvasHost(props: StudioCanvasProps) {
  return <StudioCanvasDynamic {...props} />;
}
