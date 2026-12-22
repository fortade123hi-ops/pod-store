import { z } from "zod";
import { contrastColor } from "@/lib/color";
import {
  DEFAULT_TEXT,
  DEFAULT_TEXT_FONT_SIZE,
  MAX_TEXT_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_TEXT_FONT_SIZE,
} from "@/lib/studio/constants";
import type { PrintArea } from "@/lib/studio/quality";
import { computePrintDpi, qualityFromDpi } from "@/lib/studio/quality";
import type {
  ImageLayer,
  PersistedCanvasState,
  PersistedStudioLayer,
  StudioCanvasState,
  StudioImageMimeType,
  StudioLayer,
  StudioSide,
  TextLayer,
} from "@/lib/studio/types";

/* ------------------------------------------------------------------ */
/* Identifiers                                                         */
/* ------------------------------------------------------------------ */

/** UUID v4 when the browser provides it, otherwise a safe random id. */
export function createStudioId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  const random = Math.random().toString(36).slice(2, 12);
  const time = Date.now().toString(36);
  return `${time}-${random}-${Math.random().toString(36).slice(2, 8)}`;
}

/* ------------------------------------------------------------------ */
/* Geometry helpers                                                    */
/* ------------------------------------------------------------------ */

/** Normalise an angle in degrees to the (-180, 180] range. */
export function normalizeRotation(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  const wrapped = ((((degrees + 180) % 360) + 360) % 360) - 180;
  const rounded = Math.round(wrapped * 100) / 100;
  return rounded <= -180 ? 180 : rounded;
}

/** Rough text block height (updated precisely from Konva after transforms). */
export function estimateTextHeight(
  text: string,
  fontSize: number,
  width: number,
): number {
  const perChar = fontSize * 0.55;
  const perLine = Math.max(1, Math.floor(width / Math.max(1, perChar)));
  const lines = text.split("\n").reduce((total, paragraph) => {
    const length = Math.max(1, paragraph.length);
    return total + Math.max(1, Math.ceil(length / perLine));
  }, 0);
  return Math.round(lines * fontSize * 1.3);
}

/**
 * Fit an image inside the printable area (with a small breathing margin),
 * centred, preserving its aspect ratio. Small images are scaled up so they
 * remain visible — the DPI check will flag them if that hurts print quality.
 */
export function fitImageInArea(
  naturalWidth: number,
  naturalHeight: number,
  area: PrintArea,
): { x: number; y: number; width: number; height: number } {
  const boxWidth = area.width * 0.86;
  const boxHeight = area.height * 0.86;
  const safeW = Math.max(1, naturalWidth);
  const safeH = Math.max(1, naturalHeight);
  const scale = Math.min(boxWidth / safeW, boxHeight / safeH);
  const width = Math.round(safeW * scale * 100) / 100;
  const height = Math.round(safeH * scale * 100) / 100;
  return {
    x: Math.round((area.x + (area.width - width) / 2) * 100) / 100,
    y: Math.round((area.y + (area.height - height) / 2) * 100) / 100,
    width,
    height,
  };
}

/* ------------------------------------------------------------------ */
/* Layer factories                                                     */
/* ------------------------------------------------------------------ */

export function createImageLayer(options: {
  src: string;
  file: File;
  originalFilename: string;
  mimeType: StudioImageMimeType;
  naturalWidth: number;
  naturalHeight: number;
  fileSizeBytes: number;
  area: PrintArea;
}): ImageLayer {
  const placement = fitImageInArea(
    options.naturalWidth,
    options.naturalHeight,
    options.area,
  );
  const dpi = computePrintDpi(
    options.naturalWidth,
    options.naturalHeight,
    placement.width,
    placement.height,
    options.area,
  );
  return {
    id: createStudioId(),
    type: "image",
    ...placement,
    rotation: 0,
    src: options.src,
    file: options.file,
    originalFilename: options.originalFilename,
    mimeType: options.mimeType,
    naturalWidth: options.naturalWidth,
    naturalHeight: options.naturalHeight,
    fileSizeBytes: options.fileSizeBytes,
    dpi: Math.round(dpi),
    quality: qualityFromDpi(dpi),
  };
}

/** Recompute an image layer's DPI after it has been moved/resized. */
export function withImageGeometry(
  layer: ImageLayer,
  geometry: { x: number; y: number; width: number; height: number; rotation: number },
  area: PrintArea,
): ImageLayer {
  const width = Math.max(8, geometry.width);
  const height = Math.max(8, geometry.height);
  const dpi = computePrintDpi(
    layer.naturalWidth,
    layer.naturalHeight,
    width,
    height,
    area,
  );
  return {
    ...layer,
    x: Math.round(geometry.x * 100) / 100,
    y: Math.round(geometry.y * 100) / 100,
    width: Math.round(width * 100) / 100,
    height: Math.round(height * 100) / 100,
    rotation: normalizeRotation(geometry.rotation),
    dpi: Math.round(dpi),
    quality: qualityFromDpi(dpi),
  };
}

export function createTextLayer(options: {
  area: PrintArea;
  garmentHex: string;
  text?: string;
}): TextLayer {
  const width = Math.round(options.area.width * 0.8);
  const fontSize = DEFAULT_TEXT_FONT_SIZE;
  const text = options.text ?? DEFAULT_TEXT;
  return {
    id: createStudioId(),
    type: "text",
    x: Math.round((options.area.x + (options.area.width - width) / 2) * 100) / 100,
    y: Math.round((options.area.y + options.area.height * 0.34) * 100) / 100,
    width,
    height: estimateTextHeight(text, fontSize, width),
    rotation: 0,
    text,
    fontSize,
    fontFamily: "cairo",
    fill: contrastColor(options.garmentHex),
    fontStyle: "bold",
    align: "center",
  };
}

/** A copy of a layer placed slightly down/right of the original. */
export function duplicateStudioLayer(layer: StudioLayer): StudioLayer {
  const base = {
    ...layer,
    id: createStudioId(),
    x: Math.round((layer.x + 18) * 100) / 100,
    y: Math.round((layer.y + 18) * 100) / 100,
  };
  return base;
}

/* ------------------------------------------------------------------ */
/* State helpers                                                       */
/* ------------------------------------------------------------------ */

export const EMPTY_CANVAS_STATE: StudioCanvasState = {
  version: 1,
  front: [],
  back: [],
};

export function getSideLayers(
  state: StudioCanvasState,
  side: StudioSide,
): StudioLayer[] {
  return state[side];
}

export function setSideLayers(
  state: StudioCanvasState,
  side: StudioSide,
  layers: StudioLayer[],
): StudioCanvasState {
  return { ...state, [side]: layers };
}

export function updateLayerInState(
  state: StudioCanvasState,
  side: StudioSide,
  layerId: string,
  updater: (layer: StudioLayer) => StudioLayer,
): StudioCanvasState {
  const layers = state[side];
  if (!layers.some((layer) => layer.id === layerId)) return state;
  let changed = false;
  const nextLayers = layers.map((layer) => {
    if (layer.id !== layerId) return layer;
    const next = updater(layer);
    if (next !== layer) changed = true;
    return next;
  });
  if (!changed) return state;
  return { ...state, [side]: nextLayers };
}

export function countLayersInState(state: StudioCanvasState): number {
  return state.front.length + state.back.length;
}

/** First non-empty side, front preferred — used for the cart thumbnail. */
export function getPreviewSide(state: StudioCanvasState): StudioSide | null {
  if (state.front.length > 0) return "front";
  if (state.back.length > 0) return "back";
  return null;
}

/** Strip runtime-only browser fields before persisting or posting. */
export function serializeCanvasState(
  state: StudioCanvasState,
): PersistedCanvasState {
  const strip = (layer: StudioLayer): PersistedStudioLayer => {
    if (layer.type === "text") return { ...layer };
    return {
      id: layer.id,
      type: "image",
      x: layer.x,
      y: layer.y,
      width: layer.width,
      height: layer.height,
      rotation: layer.rotation,
      originalFilename: layer.originalFilename,
      mimeType: layer.mimeType,
      naturalWidth: layer.naturalWidth,
      naturalHeight: layer.naturalHeight,
      fileSizeBytes: layer.fileSizeBytes,
      dpi: layer.dpi,
      quality: layer.quality,
    };
  };
  return {
    version: 1,
    front: state.front.map(strip),
    back: state.back.map(strip),
  };
}

/* ------------------------------------------------------------------ */
/* Validation (persisted snapshot)                                     */
/* ------------------------------------------------------------------ */

const hexColor = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "invalid_hex_color");

const baseLayerSchema = z.object({
  id: z.string().min(1).max(80),
  x: z.number().finite(),
  y: z.number().finite(),
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
  rotation: z.number().finite(),
});

const persistedImageLayerSchema = baseLayerSchema.extend({
  type: z.literal("image"),
  originalFilename: z.string().min(1).max(255),
  mimeType: z.enum(["image/png", "image/jpeg"]),
  naturalWidth: z.number().int().positive(),
  naturalHeight: z.number().int().positive(),
  fileSizeBytes: z.number().int().nonnegative(),
  dpi: z.number().nonnegative().nullable(),
  quality: z.enum(["ok", "low", "unknown"]),
});

const persistedTextLayerSchema = baseLayerSchema.extend({
  type: z.literal("text"),
  text: z.string().min(1).max(MAX_TEXT_LENGTH),
  fontSize: z.number().min(MIN_TEXT_FONT_SIZE).max(MAX_TEXT_FONT_SIZE),
  fontFamily: z.enum(["cairo", "tahoma", "serif"]),
  fill: hexColor,
  fontStyle: z.enum(["normal", "bold"]),
  align: z.enum(["left", "center", "right"]),
});

export const persistedLayerSchema = z.discriminatedUnion("type", [
  persistedImageLayerSchema,
  persistedTextLayerSchema,
]);

export const persistedCanvasStateSchema = z.object({
  version: z.literal(1),
  front: z.array(persistedLayerSchema).max(40),
  back: z.array(persistedLayerSchema).max(40),
});
