/**
 * Custom Design Studio canvas model (version 1).
 *
 * Layer coordinates live in "stage units" (a fixed 600×720 design space) so
 * the persisted snapshot (`canvas_state` / `design_snapshot`) is independent
 * of the viewport size. Image layers carry runtime-only browser fields
 * (`src`, `file`) that are stripped before anything is persisted or posted.
 */

export type StudioSide = "front" | "back";

export type DesignQuality = "ok" | "low" | "unknown";

export type StudioFontId = "cairo" | "tahoma" | "serif";

export type StudioTextAlign = "left" | "center" | "right";

export type StudioImageMimeType = "image/png" | "image/jpeg";

type LayerBase = {
  id: string;
  /** Top-left corner of the unrotated box, in stage units. */
  x: number;
  y: number;
  /** Untransformed box size, in stage units. */
  width: number;
  height: number;
  /** Degrees around the top-left corner (Konva's rotation origin). */
  rotation: number;
};

export type ImageLayer = LayerBase & {
  type: "image";
  /** Runtime-only data URL used to draw the image on the canvas. */
  src: string;
  /** Runtime-only original file uploaded untouched to `design-assets`. */
  file: File;
  originalFilename: string;
  mimeType: StudioImageMimeType;
  naturalWidth: number;
  naturalHeight: number;
  fileSizeBytes: number;
  /** Effective print resolution (min of horizontal/vertical DPI). */
  dpi: number | null;
  quality: DesignQuality;
};

export type TextLayer = LayerBase & {
  type: "text";
  text: string;
  fontSize: number;
  fontFamily: StudioFontId;
  /** CSS colour of the text. */
  fill: string;
  fontStyle: "normal" | "bold";
  align: StudioTextAlign;
};

export type StudioLayer = ImageLayer | TextLayer;

/** Serializable image layer (no data URL, no `File`). */
export type PersistedImageLayer = Omit<ImageLayer, "src" | "file">;
export type PersistedTextLayer = TextLayer;
export type PersistedStudioLayer = PersistedImageLayer | PersistedTextLayer;

/**
 * Snapshot stored in `designs.canvas_state` and forwarded to `place_order`.
 * `front` and `back` are always arrays (`design_is_empty` checks their length).
 */
export type PersistedCanvasState = {
  version: 1;
  front: PersistedStudioLayer[];
  back: PersistedStudioLayer[];
};

/** Live editor state (image layers still hold their data URL + file). */
export type StudioCanvasState = {
  version: 1;
  front: StudioLayer[];
  back: StudioLayer[];
};

/** Output of one low-resolution mockup render, ready for Storage upload. */
export type PreviewRender = {
  side: StudioSide;
  dataUrl: string;
  mimeType: "image/jpeg";
  width: number;
  height: number;
  sizeBytes: number;
};

/** Ready-made pattern image offered to Studio visitors (admin-managed). */
export type StudioPattern = {
  id: string;
  name: string;
  url: string;
};
