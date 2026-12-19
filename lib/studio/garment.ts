import type { GarmentType } from "@/lib/catalog/types";
import { normalizeHex, relativeLuminance } from "@/lib/color";
import type { PrintArea } from "@/lib/studio/quality";
import type { StudioSide } from "@/lib/studio/types";

/* ------------------------------------------------------------------ */
/* Printable areas (stage units + physical inches)                     */
/* ------------------------------------------------------------------ */

/**
 * Printable area per garment type and side, in the 600×720 stage space.
 * The inch dimensions drive the print-quality (DPI) check on upload.
 */
export const PRINTABLE_AREAS: Record<
  GarmentType,
  Record<StudioSide, PrintArea>
> = {
  tshirt: {
    front: { x: 180, y: 175, width: 240, height: 280, widthIn: 12, heightIn: 14 },
    back: { x: 166, y: 160, width: 258, height: 301, widthIn: 12, heightIn: 14 },
  },
  hoodie: {
    front: { x: 195, y: 250, width: 210, height: 210, widthIn: 10, heightIn: 10 },
    back: { x: 175, y: 170, width: 250, height: 250, widthIn: 12, heightIn: 12 },
  },
  sweatshirt: {
    front: { x: 195, y: 190, width: 210, height: 252, widthIn: 10, heightIn: 12 },
    back: { x: 174, y: 170, width: 252, height: 294, widthIn: 12, heightIn: 14 },
  },
  longsleeve: {
    front: { x: 195, y: 190, width: 210, height: 252, widthIn: 10, heightIn: 12 },
    back: { x: 174, y: 170, width: 252, height: 294, widthIn: 12, heightIn: 14 },
  },
  tote: {
    front: { x: 190, y: 330, width: 220, height: 220, widthIn: 10, heightIn: 10 },
    back: { x: 190, y: 330, width: 220, height: 220, widthIn: 10, heightIn: 10 },
  },
  cap: {
    front: { x: 200, y: 235, width: 200, height: 125, widthIn: 4, heightIn: 2.5 },
    back: { x: 225, y: 248, width: 150, height: 75, widthIn: 3, heightIn: 1.5 },
  },
};

export function getPrintableArea(
  garmentType: GarmentType,
  side: StudioSide,
): PrintArea {
  return PRINTABLE_AREAS[garmentType]?.[side] ?? PRINTABLE_AREAS.tshirt.front;
}

/* ------------------------------------------------------------------ */
/* Garment mockup vector art                                           */
/* ------------------------------------------------------------------ */

export type GarmentShapeSpec =
  | {
      kind: "path";
      data: string;
      fill?: string;
      stroke?: string;
      strokeWidth?: number;
      lineCap?: "round";
      lineJoin?: "round";
    }
  | {
      kind: "line";
      points: number[];
      stroke: string;
      strokeWidth: number;
      lineCap?: "round";
    };

type Palette = {
  fill: string;
  outline: string;
  lineStrong: string;
  lineSoft: string;
  shade: string;
};

function garmentPalette(colorHex: string): Palette {
  const fill = normalizeHex(colorHex) ?? "#FFFFFF";
  const dark = relativeLuminance(fill) < 0.36;
  return {
    fill,
    outline: dark ? "rgba(255,255,255,0.32)" : "rgba(10,10,10,0.26)",
    lineStrong: dark ? "rgba(255,255,255,0.55)" : "rgba(10,10,10,0.42)",
    lineSoft: dark ? "rgba(255,255,255,0.28)" : "rgba(10,10,10,0.20)",
    shade: dark ? "rgba(255,255,255,0.10)" : "rgba(10,10,10,0.07)",
  };
}

const TSHIRT_BODY =
  "M 196 92 L 74 168 L 112 262 L 172 222 L 160 652 L 440 652 L 428 222 L 488 262 L 526 168 L 404 92 Q 300 172 196 92 Z";
const HOODIE_BODY =
  "M 238 88 Q 300 38 362 88 L 468 138 L 560 556 L 472 578 L 426 304 L 440 672 L 160 672 L 174 304 L 128 578 L 40 556 L 132 138 Z";
const SWEATSHIRT_BODY =
  "M 198 98 L 80 168 L 46 556 L 136 578 L 172 262 L 160 658 L 440 658 L 428 262 L 464 578 L 554 556 L 520 168 L 402 98 Q 300 174 198 98 Z";
const TOTE_BODY = "M 148 232 L 452 232 L 470 652 L 130 652 Z";
const CAP_CROWN =
  "M 150 356 Q 148 152 300 148 Q 452 152 450 356 Z";
const CAP_BRIM =
  "M 144 356 Q 300 438 456 356 Q 474 398 432 420 Q 300 472 168 420 Q 126 398 144 356 Z";

function bodyShape(p: Palette, data: string): GarmentShapeSpec {
  return {
    kind: "path",
    data,
    fill: p.fill,
    stroke: p.outline,
    strokeWidth: 3,
    lineJoin: "round",
  };
}

function strokeDetail(
  p: Palette,
  data: string,
  strength: "strong" | "soft" = "strong",
  strokeWidth = 5,
): GarmentShapeSpec {
  return {
    kind: "path",
    data,
    stroke: strength === "strong" ? p.lineStrong : p.lineSoft,
    strokeWidth,
    lineCap: "round",
    lineJoin: "round",
  };
}

/**
 * Ordered vector shapes that draw a stylised garment mockup for `colorHex`.
 * Shared by the live Konva stage and the offscreen preview exporter so both
 * always stay visually identical.
 */
export function getGarmentShapes(
  garmentType: GarmentType,
  colorHex: string,
): GarmentShapeSpec[] {
  const p = garmentPalette(colorHex);

  switch (garmentType) {
    case "hoodie":
      return [
        bodyShape(p, HOODIE_BODY),
        {
          kind: "path",
          data: "M 252 98 Q 300 186 348 98 Q 300 132 252 98 Z",
          fill: p.shade,
        },
        strokeDetail(p, "M 252 98 Q 300 186 348 98", "strong", 6),
        {
          kind: "line",
          points: [284, 148, 278, 236],
          stroke: p.lineStrong,
          strokeWidth: 4,
          lineCap: "round",
        },
        {
          kind: "line",
          points: [316, 148, 322, 236],
          stroke: p.lineStrong,
          strokeWidth: 4,
          lineCap: "round",
        },
        strokeDetail(
          p,
          "M 222 648 L 246 566 Q 300 580 354 566 L 378 648",
          "soft",
          5,
        ),
      ];
    case "sweatshirt":
    case "longsleeve":
      return [
        bodyShape(p, SWEATSHIRT_BODY),
        strokeDetail(p, "M 226 106 Q 300 158 374 106", "strong", 5),
        strokeDetail(p, "M 162 638 L 438 638", "soft", 4),
        strokeDetail(p, "M 52 540 L 138 562", "soft", 4),
        strokeDetail(p, "M 462 562 L 548 540", "soft", 4),
      ];
    case "tote":
      return [
        bodyShape(p, TOTE_BODY),
        strokeDetail(p, "M 150 262 L 450 262", "soft", 4),
        {
          kind: "path",
          data: "M 228 232 Q 228 92 300 92 Q 372 92 372 232",
          stroke: p.lineStrong,
          strokeWidth: 12,
          lineCap: "round",
        },
        {
          kind: "line",
          points: [206, 230, 206, 250],
          stroke: p.lineStrong,
          strokeWidth: 10,
          lineCap: "round",
        },
        {
          kind: "line",
          points: [394, 230, 394, 250],
          stroke: p.lineStrong,
          strokeWidth: 10,
          lineCap: "round",
        },
      ];
    case "cap":
      return [
        bodyShape(p, CAP_CROWN),
        strokeDetail(p, "M 300 150 Q 232 220 224 354", "soft", 4),
        strokeDetail(p, "M 300 150 Q 368 220 376 354", "soft", 4),
        {
          kind: "path",
          data: "M 300 138 Q 312 138 312 150 Q 312 162 300 162 Q 288 162 288 150 Q 288 138 300 138 Z",
          fill: p.fill,
          stroke: p.outline,
          strokeWidth: 2,
        },
        {
          kind: "path",
          data: CAP_BRIM,
          fill: p.shade,
          stroke: p.outline,
          strokeWidth: 3,
          lineJoin: "round",
        },
      ];
    case "tshirt":
    default:
      return [
        bodyShape(p, TSHIRT_BODY),
        strokeDetail(p, "M 224 101 Q 300 156 376 101", "strong", 5),
        strokeDetail(p, "M 88 186 L 122 252", "soft", 4),
        strokeDetail(p, "M 512 186 L 478 252", "soft", 4),
      ];
  }
}
