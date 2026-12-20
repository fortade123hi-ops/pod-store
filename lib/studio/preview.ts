import Konva from "konva";
import type { GarmentType } from "@/lib/catalog/types";
import {
  PREVIEW_HEIGHT,
  PREVIEW_JPEG_QUALITY,
  PREVIEW_MIME_TYPE,
  PREVIEW_PIXEL_RATIO,
  PREVIEW_WIDTH,
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from "@/lib/studio/constants";
import { resolveStudioFontFamily } from "@/lib/studio/fonts";
import { getGarmentShapes } from "@/lib/studio/garment";
import type {
  PreviewRender,
  StudioLayer,
  StudioSide,
} from "@/lib/studio/types";

/**
 * Renders a low-resolution mockup of one side (garment + placed layers, no
 * selection handles or print-area guides) entirely off-screen using plain
 * Konva, then returns it as a JPEG data URL (300×360 by default).
 *
 * Kept out of the initial bundle: callers `await import()` this module only
 * when the user submits a design.
 */

const PREVIEW_BACKGROUND = "#f4f4f5";

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image_load_failed"));
    image.src = src;
  });
}

export type RenderPreviewOptions = {
  garmentType: GarmentType;
  colorHex: string;
  side: StudioSide;
  layers: StudioLayer[];
};

export async function renderPreview(
  options: RenderPreviewOptions,
): Promise<PreviewRender> {
  const { garmentType, colorHex, side, layers } = options;

  if (typeof document !== "undefined" && "fonts" in document) {
    try {
      await document.fonts.ready;
    } catch {
      // Font loading API unavailable — fall back to whatever is loaded.
    }
  }

  const images = new Map<string, HTMLImageElement>();
  await Promise.all(
    layers
      .filter((layer) => layer.type === "image")
      .map(async (layer) => {
        if (layer.type !== "image") return;
        images.set(layer.id, await loadHtmlImage(layer.src));
      }),
  );

  const container = document.createElement("div");
  container.setAttribute("aria-hidden", "true");
  container.style.cssText =
    "position:fixed;left:-10000px;top:0;width:600px;height:720px;overflow:hidden;pointer-events:none;opacity:0;";
  document.body.appendChild(container);

  const stage = new Konva.Stage({
    container,
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
  });

  try {
    const layer = new Konva.Layer({ listening: false });
    stage.add(layer);

    layer.add(
      new Konva.Rect({
        x: 0,
        y: 0,
        width: STAGE_WIDTH,
        height: STAGE_HEIGHT,
        fill: PREVIEW_BACKGROUND,
        listening: false,
      }),
    );

    const garment = new Konva.Group({ listening: false });
    for (const spec of getGarmentShapes(garmentType, colorHex)) {
      if (spec.kind === "path") {
        garment.add(
          new Konva.Path({
            data: spec.data,
            fill: spec.fill,
            stroke: spec.stroke,
            strokeWidth: spec.strokeWidth,
            lineCap: spec.lineCap,
            lineJoin: spec.lineJoin,
            listening: false,
          }),
        );
      } else {
        garment.add(
          new Konva.Line({
            points: spec.points,
            stroke: spec.stroke,
            strokeWidth: spec.strokeWidth,
            lineCap: spec.lineCap,
            listening: false,
          }),
        );
      }
    }
    layer.add(garment);

    for (const item of layers) {
      if (item.type === "image") {
        const image = images.get(item.id);
        if (!image) continue;
        layer.add(
          new Konva.Image({
            image,
            x: item.x,
            y: item.y,
            width: item.width,
            height: item.height,
            rotation: item.rotation,
            listening: false,
          }),
        );
      } else {
        layer.add(
          new Konva.Text({
            x: item.x,
            y: item.y,
            width: item.width,
            text: item.text,
            fontSize: item.fontSize,
            fontFamily: resolveStudioFontFamily(item.fontFamily),
            fill: item.fill,
            fontStyle: item.fontStyle,
            align: item.align,
            // Match the live stage: render Arabic text with the RTL bidi algorithm.
            direction: "rtl",
            rotation: item.rotation,
            wrap: "word",
            lineHeight: 1.3,
            listening: false,
          }),
        );
      }
    }

    layer.draw();

    const dataUrl = stage.toDataURL({
      mimeType: PREVIEW_MIME_TYPE,
      quality: PREVIEW_JPEG_QUALITY,
      pixelRatio: PREVIEW_PIXEL_RATIO,
    });

    return {
      side,
      dataUrl,
      mimeType: PREVIEW_MIME_TYPE,
      width: PREVIEW_WIDTH,
      height: PREVIEW_HEIGHT,
      sizeBytes: dataUrlToBlob(dataUrl).size,
    };
  } finally {
    stage.destroy();
    container.remove();
  }
}

/** Decode a base64 data URL into a Blob (browser only). */
export function dataUrlToBlob(dataUrl: string): Blob {
  const match = /^data:([^;,]+)?(;base64)?,([\s\S]*)$/.exec(dataUrl);
  if (!match) throw new Error("invalid_data_url");
  const mimeType = match[1] || "application/octet-stream";
  const isBase64 = Boolean(match[2]);
  const payload = match[3] ?? "";

  if (!isBase64) {
    return new Blob([decodeURIComponent(payload)], { type: mimeType });
  }

  const binary = window.atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("canvas_encode_failed"));
    }, mimeType);
  });
}

export type PreviewDownload = {
  blob: Blob;
  filename: string;
  width: number;
  height: number;
};

/**
 * Low-resolution, watermarked PNG preview for sharing on WhatsApp: renders the
 * same mockup as `renderPreview`, then overlays a subtle diagonal "ستايلك"
 * watermark and a bottom "ستايلك — معاينة" pill.
 */
export async function renderWatermarkedPreview(
  options: RenderPreviewOptions,
): Promise<PreviewDownload> {
  const preview = await renderPreview(options);
  const image = await loadHtmlImage(preview.dataUrl);

  const canvas = document.createElement("canvas");
  canvas.width = preview.width;
  canvas.height = preview.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas_unavailable");

  ctx.drawImage(image, 0, 0, preview.width, preview.height);

  const fontFamily =
    getComputedStyle(document.body).fontFamily || "sans-serif";

  // Subtle diagonal watermark across the middle of the mockup.
  ctx.save();
  ctx.translate(preview.width / 2, preview.height / 2);
  ctx.rotate(-Math.PI / 9);
  ctx.globalAlpha = 0.18;
  ctx.fillStyle = "#0a0a0a";
  ctx.font = `900 46px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.fillText("ستايلك", 0, 0);
  ctx.restore();

  // Bottom pill: always readable regardless of the garment colour.
  const label = "ستايلك — معاينة";
  ctx.font = `700 14px ${fontFamily}`;
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const pillHeight = 28;
  const pillWidth = Math.min(
    preview.width - 20,
    Math.ceil(ctx.measureText(label).width) + 28,
  );
  const pillX = (preview.width - pillWidth) / 2;
  const pillY = preview.height - pillHeight - 10;

  ctx.fillStyle = "rgba(10, 10, 10, 0.8)";
  fillRoundedRect(ctx, pillX, pillY, pillWidth, pillHeight, pillHeight / 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.fillText(label, preview.width / 2, pillY + pillHeight / 2 + 0.5);

  const blob = await canvasToBlob(canvas, "image/png");
  return {
    blob,
    filename: `stylek-preview-${options.side}.png`,
    width: preview.width,
    height: preview.height,
  };
}
