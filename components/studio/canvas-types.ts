import type { GarmentType } from "@/lib/catalog/types";
import type { StudioLayer, StudioSide } from "@/lib/studio/types";

/** Post-transform geometry reported by the Konva transformer, in stage units. */
export type LayerGeometry = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  scaleX: number;
  scaleY: number;
};

export type StudioCanvasProps = {
  garmentType: GarmentType;
  colorHex: string;
  side: StudioSide;
  layers: StudioLayer[];
  selectedId: string | null;
  showGuides: boolean;
  onSelect: (id: string | null) => void;
  onLayerDragEnd: (id: string, x: number, y: number) => void;
  onLayerTransformEnd: (id: string, geometry: LayerGeometry) => void;
};
