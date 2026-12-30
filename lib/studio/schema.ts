import { z } from "zod";
import {
  MAX_TEXT_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_TEXT_FONT_SIZE,
} from "@/lib/studio/constants";

/**
 * Runtime validation for persisted studio snapshots.
 *
 * Kept in its own module so the interactive studio workspace (which only
 * manipulates canvas state) does not pull Zod into its initial client bundle.
 * The schema is imported by the add-to-cart persistence flow and the admin
 * order snapshot viewer, where snapshots are parsed.
 */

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
