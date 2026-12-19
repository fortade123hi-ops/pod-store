import type { StudioFontId } from "@/lib/studio/types";

/**
 * Resolve a studio font id to a CSS font-family list usable by the canvas 2D
 * API (Konva sets `ctx.font` directly, where CSS variables are not allowed).
 *
 * "Cairo" is loaded through `next/font` under a generated family name, so we
 * read the family actually applied to <body> at runtime.
 */
export function resolveStudioFontFamily(id: StudioFontId): string {
  if (id === "tahoma") return "Tahoma, Arial, Helvetica, sans-serif";
  if (id === "serif") return "Georgia, 'Times New Roman', serif";

  if (typeof document !== "undefined") {
    const family = window.getComputedStyle(document.body).fontFamily;
    if (family) return family;
  }
  return "Cairo, sans-serif";
}
