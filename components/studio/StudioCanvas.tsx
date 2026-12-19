"use client";

import { useEffect, useRef, useState } from "react";
import type Konva from "konva";
import type { KonvaEventObject } from "konva/lib/Node";
import {
  Group,
  Image as KonvaImage,
  Layer,
  Line,
  Path,
  Rect,
  Stage,
  Text as KonvaText,
  Transformer,
} from "react-konva";
import type {
  LayerGeometry,
  StudioCanvasProps,
} from "@/components/studio/canvas-types";
import {
  STAGE_HEIGHT,
  STAGE_WIDTH,
} from "@/lib/studio/constants";
import { resolveStudioFontFamily } from "@/lib/studio/fonts";
import {
  getGarmentShapes,
  getPrintableArea,
} from "@/lib/studio/garment";
import type { ImageLayer, TextLayer } from "@/lib/studio/types";

/**
 * Live Konva stage: garment mockup + printable-area guide + draggable,
 * resizable and rotatable image/text layers with a selection Transformer.
 *
 * Loaded only on the client via `next/dynamic(..., { ssr: false })`.
 */

const NODE_NAME = "studio-object";
const nodeId = (layerId: string) => `obj-${layerId}`;

/** Load an image layer's data URL into an `HTMLImageElement` for Konva. */
function useHtmlImage(src: string): HTMLImageElement | null {
  const [image, setImage] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const element = new window.Image();
    element.onload = () => {
      if (!cancelled) setImage(element);
    };
    element.src = src;
    return () => {
      cancelled = true;
      element.onload = null;
    };
  }, [src]);

  return image;
}

function ImageLayerNode({
  layer,
  onSelect,
  onDragEnd,
}: {
  layer: ImageLayer;
  onSelect: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
}) {
  const image = useHtmlImage(layer.src);

  return (
    <KonvaImage
      id={nodeId(layer.id)}
      name={NODE_NAME}
      image={image ?? undefined}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      height={layer.height}
      rotation={layer.rotation}
      draggable
      onClick={() => onSelect(layer.id)}
      onTap={() => onSelect(layer.id)}
      onDragStart={() => onSelect(layer.id)}
      onDragEnd={(event) =>
        onDragEnd(layer.id, event.target.x(), event.target.y())
      }
    />
  );
}

function TextLayerNode({
  layer,
  onSelect,
  onDragEnd,
}: {
  layer: TextLayer;
  onSelect: (id: string) => void;
  onDragEnd: (id: string, x: number, y: number) => void;
}) {
  return (
    <KonvaText
      id={nodeId(layer.id)}
      name={NODE_NAME}
      x={layer.x}
      y={layer.y}
      width={layer.width}
      text={layer.text}
      fontSize={layer.fontSize}
      fontFamily={resolveStudioFontFamily(layer.fontFamily)}
      fill={layer.fill}
      fontStyle={layer.fontStyle}
      align={layer.align}
      // Arabic-first studio: let the canvas apply the RTL bidi algorithm so
      // mixed Arabic/Latin text and punctuation keep their logical order.
      direction="rtl"
      rotation={layer.rotation}
      wrap="word"
      lineHeight={1.3}
      draggable
      onClick={() => onSelect(layer.id)}
      onTap={() => onSelect(layer.id)}
      onDragStart={() => onSelect(layer.id)}
      onDragEnd={(event) =>
        onDragEnd(layer.id, event.target.x(), event.target.y())
      }
    />
  );
}

export function StudioCanvas({
  garmentType,
  colorHex,
  side,
  layers,
  selectedId,
  showGuides,
  onSelect,
  onLayerDragEnd,
  onLayerTransformEnd,
}: StudioCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<Konva.Stage | null>(null);
  const transformerRef = useRef<Konva.Transformer | null>(null);
  const [width, setWidth] = useState(0);

  // Track the available width so the fixed 600×720 stage scales responsively.
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;

    const update = (nextWidth: number) => {
      const rounded = Math.max(240, Math.floor(nextWidth));
      setWidth((current) => (Math.abs(current - rounded) > 1 ? rounded : current));
    };

    update(element.clientWidth);
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) update(entry.contentRect.width);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Keep the transformer attached to the selected layer's Konva node.
  useEffect(() => {
    const transformer = transformerRef.current;
    const stage = stageRef.current;
    if (!transformer || !stage) return;

    if (!selectedId || !layers.some((layer) => layer.id === selectedId)) {
      transformer.nodes([]);
      transformer.getLayer()?.batchDraw();
      return;
    }

    const node = stage.findOne<Konva.Node>(`#${nodeId(selectedId)}`);
    transformer.nodes(node ? [node] : []);
    transformer.getLayer()?.batchDraw();
  }, [selectedId, side, layers, width]);

  const scale = width > 0 ? width / STAGE_WIDTH : 1;
  const height = width > 0 ? Math.round(width * (STAGE_HEIGHT / STAGE_WIDTH)) : 0;
  const area = getPrintableArea(garmentType, side);
  const shapes = getGarmentShapes(garmentType, colorHex);

  function handleStagePointerDown(event: KonvaEventObject<MouseEvent | TouchEvent>) {
    const stage = event.target.getStage();
    if (event.target === stage) onSelect(null);
  }

  function handleTransformEnd() {
    const transformer = transformerRef.current;
    if (!transformer) return;
    const node = transformer.nodes()[0];
    if (!node) return;

    const id = node.id().replace(/^obj-/, "");
    const scaleX = node.scaleX();
    const scaleY = node.scaleY();
    const geometry: LayerGeometry = {
      x: node.x(),
      y: node.y(),
      width: Math.max(8, node.width() * scaleX),
      height: Math.max(8, node.height() * scaleY),
      rotation: node.rotation(),
      scaleX,
      scaleY,
    };

    // Reset the node scales; React re-renders it from the updated layer props.
    node.scaleX(1);
    node.scaleY(1);
    onLayerTransformEnd(id, geometry);
  }

  return (
    <div ref={containerRef} className="w-full touch-none select-none">
      {width > 0 && (
        <Stage
          ref={stageRef}
          width={width}
          height={height}
          scaleX={scale}
          scaleY={scale}
          onMouseDown={handleStagePointerDown}
          onTouchStart={handleStagePointerDown}
          className="rounded-3xl"
        >
          <Layer>
            <Rect
              x={0}
              y={0}
              width={STAGE_WIDTH}
              height={STAGE_HEIGHT}
              fill="#f4f4f5"
              listening={false}
            />

            <Group listening={false}>
              {shapes.map((shape, index) =>
                shape.kind === "path" ? (
                  <Path
                    key={`garment-${index}`}
                    data={shape.data}
                    fill={shape.fill}
                    stroke={shape.stroke}
                    strokeWidth={shape.strokeWidth}
                    lineCap={shape.lineCap}
                    lineJoin={shape.lineJoin}
                    listening={false}
                  />
                ) : (
                  <Line
                    key={`garment-${index}`}
                    points={shape.points}
                    stroke={shape.stroke}
                    strokeWidth={shape.strokeWidth}
                    lineCap={shape.lineCap}
                    listening={false}
                  />
                ),
              )}
            </Group>

            {showGuides && (
              <Rect
                x={area.x}
                y={area.y}
                width={area.width}
                height={area.height}
                fill="rgba(5, 150, 105, 0.06)"
                stroke="#059669"
                strokeWidth={2}
                dash={[10, 8]}
                listening={false}
              />
            )}

            {layers.map((layer) =>
              layer.type === "image" ? (
                <ImageLayerNode
                  key={layer.id}
                  layer={layer}
                  onSelect={onSelect}
                  onDragEnd={onLayerDragEnd}
                />
              ) : (
                <TextLayerNode
                  key={layer.id}
                  layer={layer}
                  onSelect={onSelect}
                  onDragEnd={onLayerDragEnd}
                />
              ),
            )}

            <Transformer
              ref={transformerRef}
              rotateEnabled
              keepRatio
              flipEnabled={false}
              enabledAnchors={[
                "top-left",
                "top-center",
                "top-right",
                "middle-left",
                "middle-right",
                "bottom-left",
                "bottom-center",
                "bottom-right",
              ]}
              anchorSize={16}
              anchorCornerRadius={8}
              anchorStroke="#059669"
              anchorFill="#ffffff"
              anchorStrokeWidth={2}
              borderStroke="#059669"
              borderDash={[6, 4]}
              rotateAnchorOffset={32}
              rotateAnchorCursor="grab"
              padding={6}
              boundBoxFunc={(oldBox, newBox) =>
                newBox.width < 24 || newBox.height < 24 ? oldBox : newBox
              }
              onTransformEnd={handleTransformEnd}
            />
          </Layer>
        </Stage>
      )}
    </div>
  );
}
