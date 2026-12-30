"use client";

import Link from "next/link";
import {
  useEffect,
  useReducer,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import {
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  Loader2,
  Minus,
  Palette,
  Plus,
  Redo2,
  ShoppingBag,
  Trash2,
  TriangleAlert,
  Type,
  Undo2,
  Upload,
} from "lucide-react";
import { PriceTag } from "@/components/catalog/PriceTag";
import { GarmentPicker } from "@/components/studio/GarmentPicker";
import {
  LayerInspector,
  type TextStylePatch,
} from "@/components/studio/LayerInspector";
import { LayerList } from "@/components/studio/LayerList";
import { StudioCanvasHost } from "@/components/studio/StudioCanvasHost";
import type { LayerGeometry } from "@/components/studio/canvas-types";
import { buttonVariants } from "@/components/ui/button";
import { trackEvent } from "@/lib/analytics/client";
import { addCartItem } from "@/lib/cart/store";
import {
  getDefaultColor,
  getDefaultSize,
  getVariant,
  isColorAvailable,
} from "@/lib/catalog/selectors";
import type { ApparelSize, CatalogProduct } from "@/lib/catalog/types";
import { normalizeHex } from "@/lib/color";
import {
  countLayersInState,
  createImageLayer,
  createTextLayer,
  duplicateStudioLayer,
  estimateTextHeight,
  normalizeRotation,
  updateLayerInState,
  withImageGeometry,
} from "@/lib/studio/canvas";
import {
  ACCEPTED_IMAGE_ACCEPT,
  MAX_ORIGINAL_FILE_BYTES,
  MAX_TEXT_FONT_SIZE,
  MAX_TEXT_LENGTH,
  MIN_TEXT_FONT_SIZE,
  SIDE_ADJECTIVES,
  SIDE_LABELS,
} from "@/lib/studio/constants";
import { formatFileSize } from "@/lib/studio/format";
import { getPrintableArea } from "@/lib/studio/garment";
import {
  getLowQualityWarning,
  QUALITY_GENERAL_NOTE,
} from "@/lib/studio/quality";
import {
  resolveStudioColorId,
  resolveStudioProduct,
} from "@/lib/studio/selectors";
import type {
  StudioCanvasState,
  StudioImageMimeType,
  StudioLayer,
  StudioPattern,
  StudioSide,
} from "@/lib/studio/types";
import { cn } from "@/lib/utils";

/** Mirrors `persistedCanvasStateSchema` (max 40 layers per side). */
const MAX_LAYERS_PER_SIDE = 40;
/** `place_order` accepts at most 25 files per custom line (previews + originals). */
const MAX_IMAGES_TOTAL = 23;
/** How many undo steps are kept in memory. */
const MAX_HISTORY = 50;

type StudioWorkspaceProps = {
  /** Blank products that currently have stock, in catalog order. */
  products: CatalogProduct[];
  /** Effective SYP-per-USD rate for display, or `null` to hide SYP. */
  sypRate: number | null;
  /** Active ready-made pattern images managed by the admin. */
  patterns: StudioPattern[];
  initialProductSlug?: string | null;
  initialColorId?: string | null;
};

function emptyState(): StudioCanvasState {
  return { version: 1, front: [], back: [] };
}

type CanvasHistoryState = {
  past: StudioCanvasState[];
  present: StudioCanvasState;
  future: StudioCanvasState[];
};

type CanvasHistoryAction =
  | { type: "commit"; update: (state: StudioCanvasState) => StudioCanvasState }
  | { type: "undo" }
  | { type: "redo" };

function createCanvasHistory(): CanvasHistoryState {
  return { past: [], present: emptyState(), future: [] };
}

/**
 * Undo/redo history for the canvas. Every mutation goes through a `commit`
 * action carrying a pure updater; no-op updates don't create history entries
 * and any new change clears the redo stack.
 */
function canvasHistoryReducer(
  state: CanvasHistoryState,
  action: CanvasHistoryAction,
): CanvasHistoryState {
  switch (action.type) {
    case "commit": {
      const next = action.update(state.present);
      if (next === state.present) return state;
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: [],
      };
    }
    case "undo": {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      return {
        past: state.past.slice(0, -1),
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_HISTORY),
      };
    }
    case "redo": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return {
        past: [...state.past, state.present].slice(-MAX_HISTORY),
        present: next,
        future: rest,
      };
    }
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function countImageLayers(state: StudioCanvasState): number {
  return [...state.front, ...state.back].filter(
    (layer) => layer.type === "image",
  ).length;
}

/** Accept only PNG/JPEG (by MIME type, with an extension fallback for empty types). */
function detectImageMime(file: File): StudioImageMimeType | null {
  const type = file.type.toLowerCase();
  if (type === "image/png" || type === "image/jpeg") return type;
  if (type === "" || type === "image/jpg") {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".png")) return "image/png";
    if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
      return "image/jpeg";
    }
  }
  return null;
}

function loadImageDimensions(
  src: string,
): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const image = new window.Image();
    image.onload = () => {
      const width = image.naturalWidth || image.width;
      const height = image.naturalHeight || image.height;
      if (width > 0 && height > 0) resolve({ width, height });
      else reject(new Error("empty_image"));
    };
    image.onerror = () => reject(new Error("image_decode_failed"));
    image.src = src;
  });
}

/**
 * The Design Studio workspace: live garment mockup (front/back), uploads and
 * text layers, quality warnings, and the "add to cart" persistence flow.
 */
export function StudioWorkspace({
  products,
  sypRate,
  patterns,
  initialProductSlug = null,
  initialColorId = null,
}: StudioWorkspaceProps) {
  const [productId, setProductId] = useState(
    () => resolveStudioProduct(products, initialProductSlug).id,
  );
  const product =
    products.find((candidate) => candidate.id === productId) ?? products[0];
  const [colorId, setColorId] = useState(() =>
    resolveStudioColorId(
      resolveStudioProduct(products, initialProductSlug),
      initialColorId,
    ),
  );
  const [size, setSize] = useState<ApparelSize | null>(() => {
    const initial = resolveStudioProduct(products, initialProductSlug);
    return getDefaultSize(initial, resolveStudioColorId(initial, initialColorId));
  });

  const [side, setSide] = useState<StudioSide>("front");
  const [history, dispatchCanvas] = useReducer(
    canvasHistoryReducer,
    null,
    createCanvasHistory,
  );
  const canvasState = history.present;
  const canUndo = history.past.length > 0;
  const canRedo = history.future.length > 0;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showGuides, setShowGuides] = useState(true);
  const [quantity, setQuantity] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [uploadErrors, setUploadErrors] = useState<string[]>([]);
  const [patternsOpen, setPatternsOpen] = useState(false);
  const [patternLoadingId, setPatternLoadingId] = useState<string | null>(null);
  const [patternError, setPatternError] = useState<string | null>(null);
  const [added, setAdded] = useState<{ quantity: number } | null>(null);

  // Object URLs created for uploaded images; revoked when leaving the studio.
  // Undo/redo and "clear all" keep snapshots that may still reference them, so
  // they are deliberately kept alive until unmount (duplicated layers may
  // share one URL).
  const objectUrlsRef = useRef<Set<string>>(new Set());
  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);

  // On phones/tablets the inspector opens as a bottom sheet. Bring the stage
  // just below the sticky header so the whole preview stays visible above the
  // sheet while resizing or editing, without manual scrolling.
  useEffect(() => {
    if (!selectedId) return;
    if (!window.matchMedia("(max-width: 1023px)").matches) return;
    const stage = stageWrapRef.current;
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.top >= 60 && rect.top <= 96) return;
    stage.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedId]);

  function handleUndo() {
    if (isSubmitting || !canUndo) return;
    dispatchCanvas({ type: "undo" });
    setAdded(null);
    setActionError(null);
  }

  function handleRedo() {
    if (isSubmitting || !canRedo) return;
    dispatchCanvas({ type: "redo" });
    setAdded(null);
    setActionError(null);
  }

  // Ctrl/Cmd+Z to undo, Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y to redo. Ignored while
  // typing in form fields so native text editing keeps working there.
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (isSubmitting) return;
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "z" && key !== "y") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      event.preventDefault();
      if (key === "y" || (key === "z" && event.shiftKey)) {
        handleRedo();
      } else {
        handleUndo();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  const selectedColor =
    product.colors.find(
      (color) => color.id === colorId && isColorAvailable(product, color.id),
    ) ?? getDefaultColor(product);
  const selectedVariant = getVariant(product, selectedColor?.id, size);
  const stock = selectedVariant?.stockQuantity ?? 0;
  const unitPriceCents = selectedVariant?.priceCents ?? product.basePriceCents;
  const maxQuantity = Math.max(1, stock);
  const effectiveQuantity = Math.min(quantity, maxQuantity);
  const garmentHex = normalizeHex(selectedColor?.hexCode ?? "") ?? "#FFFFFF";
  const area = getPrintableArea(product.garmentType, side);
  const layers = canvasState[side];
  const selectedLayer = layers.find((layer) => layer.id === selectedId) ?? null;
  const selectedIndex = selectedLayer ? layers.indexOf(selectedLayer) : -1;
  const hasLayers = countLayersInState(canvasState) > 0;

  const qualityWarnings = (["front", "back"] as const).flatMap((option) =>
    canvasState[option]
      .filter((layer) => layer.type === "image" && layer.quality === "low")
      .map((layer) => {
        const message =
          layer.type === "image"
            ? getLowQualityWarning({
                filename: layer.originalFilename,
                sideLabel: SIDE_ADJECTIVES[option],
                dpi: layer.dpi,
                quality: layer.quality,
              })
            : null;
        return message ? { key: `${option}-${layer.id}`, message } : null;
      })
      .filter((entry): entry is { key: string; message: string } =>
        Boolean(entry),
      ),
  );

  /* ----------------------------- selection ----------------------------- */

  function handleProductChange(nextProductId: string) {
    const next = products.find((candidate) => candidate.id === nextProductId);
    if (!next || next.id === product.id) return;
    const nextColorId = resolveStudioColorId(next, null);
    setProductId(next.id);
    setColorId(nextColorId);
    setSize(getDefaultSize(next, nextColorId));
    setQuantity(1);
    setActionError(null);
    setAdded(null);
  }

  function handleColorChange(nextColorId: string) {
    if (nextColorId === selectedColor?.id) return;
    setColorId(nextColorId);
    setSize(getDefaultSize(product, nextColorId));
    setQuantity(1);
    setAdded(null);
  }

  function handleSizeChange(nextSize: ApparelSize) {
    if (nextSize === size) return;
    setSize(nextSize);
    setQuantity(1);
    setAdded(null);
  }

  function handleSideChange(nextSide: StudioSide) {
    if (nextSide === side) return;
    setSide(nextSide);
    setSelectedId(null);
  }

  /* ------------------------------ layers ------------------------------- */

  function handleSelect(id: string | null) {
    setSelectedId(id);
  }

  function handleLayerDragEnd(id: string, x: number, y: number) {
    dispatchCanvas({
      type: "commit",
      update: (previous) =>
        updateLayerInState(previous, side, id, (layer) => ({
          ...layer,
          x: round2(x),
          y: round2(y),
        })),
    });
    setAdded(null);
  }

  function handleLayerTransformEnd(id: string, geometry: LayerGeometry) {
    dispatchCanvas({
      type: "commit",
      update: (previous) =>
        updateLayerInState(previous, side, id, (layer) => {
          if (layer.type === "image") {
            return withImageGeometry(layer, geometry, area);
          }
          const scale = (geometry.scaleX + geometry.scaleY) / 2;
          const fontSize = clamp(
            Math.round(layer.fontSize * scale),
            MIN_TEXT_FONT_SIZE,
            MAX_TEXT_FONT_SIZE,
          );
          return {
            ...layer,
            x: round2(geometry.x),
            y: round2(geometry.y),
            width: Math.max(8, round2(geometry.width)),
            height: Math.max(8, round2(geometry.height)),
            fontSize,
            rotation: normalizeRotation(geometry.rotation),
          };
        }),
    });
    setAdded(null);
  }

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const files = Array.from(input.files ?? []);
    input.value = "";
    if (files.length === 0) return;

    const currentSide = side;
    const currentArea = getPrintableArea(product.garmentType, currentSide);
    const errors: string[] = [];
    let remaining = MAX_IMAGES_TOTAL - countImageLayers(canvasState);
    let addedCount = 0;

    for (const file of files) {
      const mimeType = detectImageMime(file);
      if (!mimeType) {
        errors.push(
          `الملف «${file.name}» ليس صورة PNG أو JPG. الصيغ المقبولة: PNG وJPG فقط.`,
        );
        continue;
      }
      if (file.size <= 0) {
        errors.push(`الملف «${file.name}» فارغ ولا يمكن استخدامه.`);
        continue;
      }
      if (file.size > MAX_ORIGINAL_FILE_BYTES) {
        errors.push(
          `حجم الصورة «${file.name}» (${formatFileSize(file.size)}) يتجاوز الحد الأقصى 25 ميغابايت.`,
        );
        continue;
      }
      if (remaining <= 0) {
        errors.push(
          `وصلت إلى الحد الأقصى لعدد الصور في التصميم الواحد (${MAX_IMAGES_TOTAL} صورة).`,
        );
        break;
      }

      const src = URL.createObjectURL(file);
      try {
        const dimensions = await loadImageDimensions(src);
        const layer = createImageLayer({
          src,
          file,
          originalFilename: file.name,
          mimeType,
          naturalWidth: dimensions.width,
          naturalHeight: dimensions.height,
          fileSizeBytes: file.size,
          area: currentArea,
        });
        objectUrlsRef.current.add(src);
        remaining -= 1;
        addedCount += 1;
        dispatchCanvas({
          type: "commit",
          update: (previous) => ({
            ...previous,
            [currentSide]: [...previous[currentSide], layer],
          }),
        });
        setSelectedId(layer.id);
      } catch {
        URL.revokeObjectURL(src);
        errors.push(
          `تعذّر قراءة الصورة «${file.name}». تأكد من أن الملف صورة صالحة.`,
        );
      }
    }

    setUploadErrors(errors);
    if (addedCount > 0) {
      setAdded(null);
      setActionError(null);
    }
  }

  /**
   * Insert an admin-managed ready-made pattern as a normal image layer. The
   * image is fetched from the public bucket, wrapped in a real PNG/JPEG `File`
   * and measured exactly like an uploaded image so checkout/print validation
   * keeps working unchanged.
   */
  async function handleSelectPattern(pattern: StudioPattern) {
    if (isSubmitting || patternLoadingId) return;

    if (layers.length >= MAX_LAYERS_PER_SIDE) {
      setPatternError("وصلت إلى الحد الأقصى لعدد العناصر على هذا الوجه.");
      return;
    }
    if (countImageLayers(canvasState) >= MAX_IMAGES_TOTAL) {
      setPatternError(
        `وصلت إلى الحد الأقصى لعدد الصور في التصميم الواحد (${MAX_IMAGES_TOTAL} صورة).`,
      );
      return;
    }

    setPatternError(null);
    setPatternLoadingId(pattern.id);
    const currentSide = side;
    const currentArea = area;

    try {
      const response = await fetch(pattern.url);
      if (!response.ok) throw new Error("fetch_failed");
      const blob = await response.blob();
      if (blob.size <= 0) throw new Error("empty_file");
      if (blob.size > MAX_ORIGINAL_FILE_BYTES) throw new Error("too_large");

      const urlName = decodeURIComponent(
        pattern.url.split("?")[0].split("/").pop() ?? "",
      );
      const mimeType = detectImageMime(
        new File([blob], urlName || "pattern", { type: blob.type }),
      );
      if (!mimeType) throw new Error("unsupported_type");

      const extension = mimeType === "image/png" ? "png" : "jpg";
      const baseName = pattern.name.trim() || "pattern";
      const file = new File([blob], `${baseName}.${extension}`, {
        type: mimeType,
      });
      const src = URL.createObjectURL(file);
      try {
        const dimensions = await loadImageDimensions(src);
        const layer = createImageLayer({
          src,
          file,
          originalFilename: file.name,
          mimeType,
          naturalWidth: dimensions.width,
          naturalHeight: dimensions.height,
          fileSizeBytes: file.size,
          area: currentArea,
        });
        objectUrlsRef.current.add(src);
        dispatchCanvas({
          type: "commit",
          update: (previous) => ({
            ...previous,
            [currentSide]: [...previous[currentSide], layer],
          }),
        });
        setSelectedId(layer.id);
        setPatternsOpen(false);
        setUploadErrors([]);
        setAdded(null);
        setActionError(null);
      } catch (error) {
        URL.revokeObjectURL(src);
        throw error;
      }
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      if (code === "too_large") {
        setPatternError(
          "حجم صورة النقش أكبر من الحد الأقصى المسموح (25 ميغابايت).",
        );
      } else if (code === "unsupported_type") {
        setPatternError(
          "صيغة صورة النقش غير مدعومة. الصيغ المقبولة: PNG وJPG فقط.",
        );
      } else if (code === "empty_file") {
        setPatternError("ملف النقش فارغ ولا يمكن استخدامه.");
      } else {
        setPatternError(
          "تعذّر تحميل صورة النقش. تحقق من اتصالك بالإنترنت وحاول مرة أخرى.",
        );
      }
    } finally {
      setPatternLoadingId(null);
    }
  }

  function handleAddText() {
    if (layers.length >= MAX_LAYERS_PER_SIDE) {
      setActionError("وصلت إلى الحد الأقصى لعدد العناصر على هذا الوجه.");
      return;
    }
    const layer = createTextLayer({ area, garmentHex });
    dispatchCanvas({
      type: "commit",
      update: (previous) => ({
        ...previous,
        [side]: [...previous[side], layer],
      }),
    });
    setSelectedId(layer.id);
    setAdded(null);
    setActionError(null);
  }

  function updateSelectedLayer(updater: (layer: StudioLayer) => StudioLayer) {
    if (!selectedLayer) return;
    const id = selectedLayer.id;
    dispatchCanvas({
      type: "commit",
      update: (previous) =>
        updateLayerInState(previous, side, id, updater),
    });
    setAdded(null);
  }

  function handleTextChange(text: string) {
    const nextText = text.slice(0, MAX_TEXT_LENGTH);
    updateSelectedLayer((layer) =>
      layer.type === "text"
        ? {
            ...layer,
            text: nextText,
            height: estimateTextHeight(nextText, layer.fontSize, layer.width),
          }
        : layer,
    );
  }

  function handleTextStyleChange(patch: TextStylePatch) {
    updateSelectedLayer((layer) => {
      if (layer.type !== "text") return layer;
      const next = { ...layer, ...patch };
      return {
        ...next,
        height: estimateTextHeight(next.text, next.fontSize, next.width),
      };
    });
  }

  function handleImageSizeChange(width: number, height: number) {
    updateSelectedLayer((layer) => {
      if (layer.type !== "image") return layer;
      // Skip duplicate commits (e.g. live input followed by blur) so undo
      // history only records real size changes.
      const roundedWidth = Math.round(width * 100) / 100;
      const roundedHeight = Math.round(height * 100) / 100;
      if (
        Math.abs(layer.width - roundedWidth) < 0.005 &&
        Math.abs(layer.height - roundedHeight) < 0.005
      ) {
        return layer;
      }
      // Keep the image's visual centre stable while resizing and keep the new
      // bounds inside the printable area so it doesn't drift off the garment.
      const centerX = layer.x + layer.width / 2;
      const centerY = layer.y + layer.height / 2;
      const x = clamp(
        centerX - width / 2,
        area.x,
        area.x + area.width - width,
      );
      const y = clamp(
        centerY - height / 2,
        area.y,
        area.y + area.height - height,
      );
      return withImageGeometry(
        layer,
        { x, y, width, height, rotation: layer.rotation },
        area,
      );
    });
  }

  function handleRotationChange(rotation: number) {
    updateSelectedLayer((layer) => ({
      ...layer,
      rotation: normalizeRotation(rotation),
    }));
  }

  function handleDuplicateSelected() {
    if (!selectedLayer) return;
    if (layers.length >= MAX_LAYERS_PER_SIDE) {
      setActionError("وصلت إلى الحد الأقصى لعدد العناصر على هذا الوجه.");
      return;
    }
    if (
      selectedLayer.type === "image" &&
      countImageLayers(canvasState) >= MAX_IMAGES_TOTAL
    ) {
      setActionError(
        `وصلت إلى الحد الأقصى لعدد الصور في التصميم الواحد (${MAX_IMAGES_TOTAL} صورة).`,
      );
      return;
    }
    const copy = duplicateStudioLayer(selectedLayer);
    const sourceId = selectedLayer.id;
    dispatchCanvas({
      type: "commit",
      update: (previous) => {
        const current = previous[side];
        const index = current.findIndex((layer) => layer.id === sourceId);
        if (index < 0) return previous;
        return {
          ...previous,
          [side]: [
            ...current.slice(0, index + 1),
            copy,
            ...current.slice(index + 1),
          ],
        };
      },
    });
    setSelectedId(copy.id);
    setAdded(null);
    setActionError(null);
  }

  function handleDeleteSelected() {
    if (!selectedLayer) return;
    const id = selectedLayer.id;
    dispatchCanvas({
      type: "commit",
      update: (previous) => ({
        ...previous,
        [side]: previous[side].filter((layer) => layer.id !== id),
      }),
    });
    setSelectedId(null);
    setAdded(null);
  }

  function handleMoveSelected(direction: "forward" | "backward") {
    if (!selectedLayer) return;
    const id = selectedLayer.id;
    dispatchCanvas({
      type: "commit",
      update: (previous) => {
        const current = previous[side];
        const index = current.findIndex((layer) => layer.id === id);
        const target = direction === "forward" ? index + 1 : index - 1;
        if (index < 0 || target < 0 || target >= current.length) {
          return previous;
        }
        const nextLayers = current.slice();
        [nextLayers[index], nextLayers[target]] = [
          nextLayers[target],
          nextLayers[index],
        ];
        return { ...previous, [side]: nextLayers };
      },
    });
    setAdded(null);
  }

  function handleClearAll() {
    if (!hasLayers || isSubmitting) return;
    dispatchCanvas({ type: "commit", update: () => emptyState() });
    setSelectedId(null);
    setUploadErrors([]);
    setActionError(null);
    setAdded(null);
  }

  async function handleDownloadPreview() {
    if (isDownloading || isSubmitting || !hasLayers) return;
    setIsDownloading(true);
    setDownloadError(null);
    try {
      // Loaded on demand so Konva preview rendering stays out of the initial bundle.
      const { renderWatermarkedPreview } = await import(
        "@/lib/studio/preview"
      );
      const { blob, filename } = await renderWatermarkedPreview({
        garmentType: product.garmentType,
        colorHex: garmentHex,
        side,
        layers,
      });
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.rel = "noopener";
        document.body.appendChild(link);
        link.click();
        link.remove();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      setDownloadError(
        "تعذّر تجهيز المعاينة. حاول مرة أخرى بعد لحظات.",
      );
    } finally {
      setIsDownloading(false);
    }
  }

  /* ------------------------------ submit ------------------------------- */

  async function handleAddToCart() {
    if (isSubmitting) return;
    setActionError(null);
    setAdded(null);

    if (!hasLayers) {
      setActionError("أضف صورة أو نصاً واحداً على الأقل قبل الإضافة إلى السلة.");
      return;
    }
    const hasEmptyText = (["front", "back"] as const).some((option) =>
      canvasState[option].some(
        (layer) => layer.type === "text" && layer.text.trim().length === 0,
      ),
    );
    if (hasEmptyText) {
      setActionError(
        "اكتب نصاً للعنصر النصي أو احذفه قبل الإضافة إلى السلة.",
      );
      return;
    }
    if (!selectedColor || !selectedVariant || stock <= 0 || !size) {
      setActionError("اختر لوناً ومقاساً متوفرين في المخزون أولاً.");
      return;
    }

    setIsSubmitting(true);
    try {
      // Supabase + persistence are only needed when the visitor actually
      // adds a design to the cart; keep them out of the studio's first load.
      const { submitDesign } = await import("@/lib/studio/service");
      const result = await submitDesign({
        product,
        color: selectedColor,
        variant: selectedVariant,
        size,
        quantity: effectiveQuantity,
        state: canvasState,
      });
      if (!result.ok) {
        setActionError(result.message);
        return;
      }
      addCartItem(result.item);
      trackEvent("add_to_cart", {
        productId: result.item.productId,
        productSlug: result.item.slug,
        valueCents: result.item.unitPriceCents * result.item.quantity,
        quantity: result.item.quantity,
        kind: "custom",
      });
      setAdded({ quantity: result.item.quantity });
    } catch {
      setActionError(
        "تعذّر تجهيز الطلب الآن. تحقّق من اتصالك بالإنترنت ثم أعد المحاولة.",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start">
      <div className="contents lg:block lg:min-w-0 lg:space-y-4">
        <section
          aria-label="لوحة التصميم والمعاينة"
          className="order-1 min-w-0 rounded-3xl border border-border bg-card p-3 shadow-soft sm:p-5"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="وجه الطباعة"
              className="inline-flex rounded-full border border-border bg-muted p-1"
            >
              {(["front", "back"] as const).map((option) => {
                const active = side === option;
                const count = canvasState[option].length;
                return (
                  <button
                    key={option}
                    type="button"
                    aria-pressed={active}
                    onClick={() => handleSideChange(option)}
                    className={cn(
                      "inline-flex h-11 items-center gap-1.5 rounded-full px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
                      active
                        ? "bg-foreground text-background shadow-sm"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {SIDE_LABELS[option]}
                    <span
                      dir="ltr"
                      className={cn(
                        "grid min-w-5 place-items-center rounded-full px-1.5 text-[11px] tabular-nums",
                        active
                          ? "bg-background/20 text-background"
                          : "bg-background text-muted-foreground",
                      )}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1">
              <button
                type="button"
                onClick={handleUndo}
                disabled={!canUndo || isSubmitting}
                aria-label="تراجع عن آخر تغيير"
                title="تراجع (Ctrl+Z)"
                className={buttonVariants({
                  variant: "ghost",
                  size: "md",
                  className: "px-3 text-xs",
                })}
              >
                <Undo2 className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                تراجع
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={!canRedo || isSubmitting}
                aria-label="إعادة التغيير الذي تم التراجع عنه"
                title="إعادة (Ctrl+Shift+Z)"
                className={buttonVariants({
                  variant: "ghost",
                  size: "md",
                  className: "px-3 text-xs",
                })}
              >
                <Redo2 className="size-4 rtl:-scale-x-100" aria-hidden="true" />
                إعادة
              </button>
              <button
                type="button"
                onClick={() => setShowGuides((value) => !value)}
                aria-pressed={showGuides}
                className={buttonVariants({
                  variant: "ghost",
                  size: "md",
                  className: "px-3 text-xs",
                })}
              >
                {showGuides ? (
                  <Eye className="size-4" aria-hidden="true" />
                ) : (
                  <EyeOff className="size-4" aria-hidden="true" />
                )}
                {showGuides ? "إخفاء حدود الطباعة" : "إظهار حدود الطباعة"}
              </button>
              <button
                type="button"
                onClick={handleClearAll}
                disabled={!hasLayers || isSubmitting}
                className={buttonVariants({
                  variant: "ghost",
                  size: "md",
                  className:
                    "px-3 text-xs text-danger hover:bg-danger/10 hover:text-danger",
                })}
              >
                <Trash2 className="size-4" aria-hidden="true" />
                مسح الكل
              </button>
            </div>
          </div>

          <div
            ref={stageWrapRef}
            className={cn(
              "mx-auto w-full scroll-mt-[4.5rem]",
              selectedLayer
                ? "max-lg:max-w-[min(100%,calc((54svh_-_4.5rem)*0.8333))] lg:max-w-[min(100%,calc(83.33svh_-_15rem))]"
                : "md:max-w-[min(100%,calc(83.33svh_-_15rem))]",
            )}
          >
            <StudioCanvasHost
              garmentType={product.garmentType}
              colorHex={garmentHex}
              side={side}
              layers={layers}
              selectedId={selectedLayer ? selectedId : null}
              showGuides={showGuides}
              eager={
                hasLayers ||
                isSubmitting ||
                isDownloading ||
                selectedLayer !== null ||
                patternsOpen
              }
              onSelect={handleSelect}
              onLayerDragEnd={handleLayerDragEnd}
              onLayerTransformEnd={handleLayerTransformEnd}
            />
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <label
              className={cn(
                buttonVariants({ variant: "primary", size: "md" }),
                "cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand",
                isSubmitting && "pointer-events-none opacity-50",
              )}
            >
              <Upload className="size-4" aria-hidden="true" />
              رفع صورة
              <input
                type="file"
                accept={ACCEPTED_IMAGE_ACCEPT}
                multiple
                disabled={isSubmitting}
                onChange={handleFiles}
                className="sr-only"
                aria-label="رفع صورة للتصميم"
              />
            </label>
            <button
              type="button"
              onClick={handleAddText}
              disabled={isSubmitting}
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              <Type className="size-4" aria-hidden="true" />
              إضافة نص
            </button>
            <button
              type="button"
              onClick={() => {
                setPatternError(null);
                setPatternsOpen((open) => !open);
              }}
              disabled={isSubmitting || patterns.length === 0}
              aria-expanded={patternsOpen}
              aria-controls="studio-patterns-panel"
              title={
                patterns.length === 0
                  ? "لا توجد نقشات جاهزة متاحة حالياً"
                  : undefined
              }
              className={buttonVariants({ variant: "secondary", size: "md" })}
            >
              <Palette className="size-4" aria-hidden="true" />
              النقشات الجاهزة
            </button>
            <button
              type="button"
              onClick={handleDownloadPreview}
              disabled={!hasLayers || isSubmitting || isDownloading}
              aria-busy={isDownloading}
              className={buttonVariants({ variant: "outline", size: "md" })}
            >
              {isDownloading ? (
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              {isDownloading ? "جارٍ تجهيز المعاينة…" : "تنزيل معاينة"}
            </button>
          </div>

          {patternsOpen && patterns.length > 0 && (
            <div
              id="studio-patterns-panel"
              className="mt-3 rounded-2xl border border-border bg-card p-3 shadow-soft sm:p-4"
            >
              <div className="mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-extrabold text-foreground">
                    النقشات الجاهزة
                  </p>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted-foreground">
                    اختر نقشة لإضافتها كصورة على الوجه الحالي، ثم اسحبها أو غيّر
                    حجمها كما تشاء.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPatternsOpen(false)}
                  className="inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 py-2 text-xs font-bold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  إغلاق
                </button>
              </div>

              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
                {patterns.map((pattern) => {
                  const isBusy = patternLoadingId === pattern.id;
                  return (
                    <li key={pattern.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectPattern(pattern)}
                        disabled={isSubmitting || patternLoadingId !== null}
                        aria-busy={isBusy}
                        className="group flex w-full flex-col overflow-hidden rounded-xl border border-border bg-background p-1.5 text-start transition-colors hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        <span className="relative grid aspect-square w-full place-items-center overflow-hidden rounded-lg bg-muted/40">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={pattern.url}
                            alt={pattern.name}
                            loading="lazy"
                            className="size-full object-contain p-1.5"
                          />
                          {isBusy && (
                            <span className="absolute inset-0 grid place-items-center bg-background/70">
                              <Loader2
                                className="size-5 animate-spin text-brand"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </span>
                        <span className="mt-1.5 block truncate px-0.5 text-[11px] font-bold text-foreground">
                          {pattern.name}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>

              {patternError && (
                <p
                  role="alert"
                  className="mt-3 flex items-start gap-2 rounded-xl border border-danger/25 bg-danger/5 px-3 py-2 text-xs font-semibold leading-6 text-danger"
                >
                  <TriangleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {patternError}
                </p>
              )}
            </div>
          )}

          {downloadError && (
            <p
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-2xl border border-danger/25 bg-danger/5 px-3.5 py-2.5 text-xs font-semibold leading-6 text-danger"
            >
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0"
                aria-hidden="true"
              />
              {downloadError}
            </p>
          )}

          <p className="mt-3 text-xs leading-6 text-muted-foreground">
            الصيغ المقبولة للصور: PNG وJPG حتى 25 ميغابايت للصورة. اسحب العنصر
            داخل المعاينة لتحريكه، واسحب المقابض لتغيير حجمه أو تدويره — تعمل
            اللمس أيضاً. اضغط على أي عنصر لتعديل عرضه وارتفاعه بالسنتيمتر
            (مع الحفاظ على نسبة الصورة) وزاوية دورانه من لوحة «العنصر المحدد»
            القريبة من المعاينة. زر «تنزيل معاينة» يحفظ صورة PNG منخفضة الدقة
            بعلامة مائية «ستايلك — معاينة» لمشاركتها مع أصدقائك.
          </p>
        </section>

        {uploadErrors.length > 0 && (
          <div
            role="alert"
            className="order-3 rounded-3xl border border-danger/25 bg-danger/5 p-4"
          >
            <p className="flex items-center gap-2 text-sm font-bold text-danger">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              تعذّر رفع بعض الملفات
            </p>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-xs leading-6 text-danger">
              {uploadErrors.map((message, index) => (
                <li key={`${index}-${message}`}>{message}</li>
              ))}
            </ul>
          </div>
        )}

        {qualityWarnings.length > 0 && (
          <div
            role="status"
            aria-live="polite"
            className="order-3 rounded-3xl border border-warning/30 bg-warning/5 p-4"
          >
            <p className="flex items-center gap-2 text-sm font-bold text-warning">
              <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
              تنبيه جودة الطباعة
            </p>
            <ul className="mt-2 space-y-2 text-xs leading-6">
              {qualityWarnings.map((warning) => (
                <li key={warning.key}>{warning.message}</li>
              ))}
            </ul>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              {QUALITY_GENERAL_NOTE}
            </p>
          </div>
        )}
      </div>

      <aside
        aria-label="أدوات التصميم والطلب"
        className="contents lg:block lg:min-w-0 lg:space-y-4"
      >
        {selectedLayer && (
          <LayerInspector
            layer={selectedLayer}
            area={area}
            canMoveForward={
              selectedIndex >= 0 && selectedIndex < layers.length - 1
            }
            canMoveBackward={selectedIndex > 0}
            onTextChange={handleTextChange}
            onTextStyleChange={handleTextStyleChange}
            onImageSizeChange={handleImageSizeChange}
            onRotationChange={handleRotationChange}
            onDuplicate={handleDuplicateSelected}
            onDelete={handleDeleteSelected}
            onMove={handleMoveSelected}
            onClose={() => handleSelect(null)}
          />
        )}

        <section
          aria-label="القطعة واللون والمقاس والطلب"
          className="order-4 rounded-3xl border border-border bg-card p-4 shadow-soft sm:p-5"
        >
          <GarmentPicker
            products={products}
            product={product}
            color={selectedColor}
            size={size}
            onProductChange={handleProductChange}
            onColorChange={handleColorChange}
            onSizeChange={handleSizeChange}
          />

          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <div>
              <p className="text-[11px] font-semibold text-muted-foreground">
                سعر القطعة المخصصة
              </p>
              <PriceTag priceCents={unitPriceCents} sypRate={sypRate} />
            </div>
            <p className="max-w-40 text-end text-[11px] leading-5 text-muted-foreground">
              التصميم على الوجهين دون تكلفة إضافية
            </p>
          </div>

          <div className="mt-4 space-y-3 border-t border-border pt-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-bold">الكمية</span>
              <div
                role="group"
                aria-label="الكمية"
                className="flex h-12 w-40 items-center justify-between rounded-full border border-border bg-background px-1"
              >
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(Math.max(1, effectiveQuantity - 1))
                  }
                  disabled={effectiveQuantity <= 1 || isSubmitting}
                  aria-label="تقليل الكمية"
                  className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <Minus className="size-4" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  aria-atomic="true"
                  className="min-w-7 text-center text-sm font-extrabold tabular-nums"
                >
                  {effectiveQuantity}
                  <span className="sr-only"> قطعة</span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity(Math.min(maxQuantity, effectiveQuantity + 1))
                  }
                  disabled={effectiveQuantity >= maxQuantity || isSubmitting}
                  aria-label="زيادة الكمية"
                  className="grid size-11 place-items-center rounded-full text-foreground transition-colors hover:bg-muted disabled:pointer-events-none disabled:opacity-40"
                >
                  <Plus className="size-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isSubmitting || stock <= 0}
              aria-busy={isSubmitting}
              className={buttonVariants({ size: "lg", className: "w-full" })}
            >
              {isSubmitting ? (
                <Loader2 className="size-5 animate-spin" aria-hidden="true" />
              ) : (
                <ShoppingBag className="size-5" aria-hidden="true" />
              )}
              {isSubmitting
                ? "جارٍ حفظ التصميم…"
                : stock <= 0
                  ? "اختر لوناً ومقاساً متوفرين"
                  : "أضف إلى السلة"}
            </button>

            <div aria-live="polite" className="space-y-2">
              {actionError && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-2xl border border-danger/25 bg-danger/5 px-3.5 py-3 text-xs leading-6 font-semibold text-danger"
                >
                  <TriangleAlert
                    className="mt-0.5 size-4 shrink-0"
                    aria-hidden="true"
                  />
                  {actionError}
                </p>
              )}
              {added && (
                <div
                  role="status"
                  className="rounded-2xl border border-brand/20 bg-brand-soft px-4 py-3 text-sm font-semibold text-brand"
                >
                  <p className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                    تمت إضافة تصميمك إلى السلة ({added.quantity})
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                    <Link
                      href="/cart"
                      className="underline underline-offset-4 hover:text-brand-hover"
                    >
                      عرض السلة
                    </Link>
                    <Link
                      href="/checkout"
                      className="underline underline-offset-4 hover:text-brand-hover"
                    >
                      إتمام الطلب
                    </Link>
                  </p>
                </div>
              )}
            </div>

            <p className="text-[11px] leading-6 text-muted-foreground">
              عند الإضافة إلى السلة نحفظ نسخة منخفضة الدقة للمعاينة ونسخاً
              أصلية كاملة الجودة من صورك لاستخدامها في الطباعة.
            </p>
          </div>
        </section>

        <LayerList
          layers={layers}
          side={side}
          selectedId={selectedLayer ? selectedId : null}
          onSelect={(id) => handleSelect(id)}
          className="order-5"
        />
      </aside>
    </div>
  );
}
