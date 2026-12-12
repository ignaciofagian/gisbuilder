import type { DrawStyle, DrawTool } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  TerraDrawCircleMode,
  TerraDrawFreehandMode,
  TerraDrawLineStringMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  TerraDrawSelectMode,
  type GeoJSONStoreFeatures,
  type HexColor,
} from 'terra-draw';
import type { DrawColors } from '@/lib/draw';
import { TerraDrawHost } from '@/lib/terra-draw-host';
import {
  DRAW_MODES,
  isDrawnShape,
  MODE_BY_TOOL,
  shapeStyle,
  toDrawFeatures,
  toExportCollection,
} from './draw-features';

export interface DrawSessionOptions {
  map: MapLibreMap;
  /** Unique per widget instance. */
  id: string;
  /** Theme colors for selection handles and vertices. */
  colors: DrawColors;
  /** Style of new shapes. */
  style: DrawStyle;
  /** Label of text shapes drawn or imported without one (translated). */
  defaultText: () => string;
  /** Called after any change to the drawn shapes. */
  onChange: () => void;
  /** Called when the selected shape changes (`null`: nothing selected). */
  onSelect: (id: string | number | null) => void;
}

/**
 * The draw widget's drawing, on Terra Draw: one mode per tool plus a select
 * mode to move, reshape and delete shapes. Each shape stores its own style
 * in its properties, so Terra Draw styles it with per-feature functions.
 */
export class DrawSession {
  private readonly host: TerraDrawHost;
  private readonly options: DrawSessionOptions;
  private style: DrawStyle;
  private nextText: string;
  private selectedId: string | number | null = null;

  constructor(options: DrawSessionOptions) {
    this.options = options;
    this.style = options.style;
    this.nextText = options.defaultText();
    this.host = new TerraDrawHost({
      map: options.map,
      prefixId: `draw-${options.id}`,
      createModes: () => this.createModes(),
      undoRedo: true,
      keepFeature: isDrawnShape,
    });
    this.host.on('finish', this.handleFinish);
    this.host.on('change', this.handleChange);
    this.host.on('select', this.handleSelect);
    this.host.on('deselect', this.handleDeselect);
  }

  /** Starts drawing with a tool, or selecting/editing with `select`. */
  setTool(tool: DrawTool | 'select'): void {
    this.host.setMode(tool === 'select' ? 'select' : MODE_BY_TOOL[tool]);
  }

  /** Stops drawing and editing; shapes stay on the map. */
  stop(): void {
    if (this.selectedId !== null && this.host.started) this.host.instance.deselectFeature(this.selectedId);
    this.host.setStatic();
  }

  /** Style of new shapes; also restyles the selected shape. */
  setStyle(style: DrawStyle): void {
    this.style = style;
    if (this.selectedId !== null && this.host.started && this.host.instance.hasFeature(this.selectedId)) {
      this.host.instance.updateFeatureProperties(this.selectedId, { ...style });
    }
  }

  /** Label of the next text shape; also relabels a selected text shape. */
  setText(text: string): void {
    this.nextText = text;
    const selected = this.selectedFeature();
    if (selected?.properties.mode === 'text' && selected.id !== undefined) {
      this.host.instance.updateFeatureProperties(selected.id, { text });
    }
  }

  selectedFeature(): GeoJSONStoreFeatures | undefined {
    if (this.selectedId === null || !this.host.started) return undefined;
    return this.host.instance.getSnapshotFeature(this.selectedId);
  }

  shapes(): GeoJSONStoreFeatures[] {
    return this.host.features();
  }

  deleteSelected(): void {
    if (this.selectedId === null || !this.host.started) return;
    const id = this.selectedId;
    this.host.instance.deselectFeature(id);
    this.host.instance.removeFeatures([id]);
  }

  clear(): void {
    if (!this.host.started) return;
    this.host.instance.clear();
    this.selectedId = null;
    this.options.onSelect(null);
    this.options.onChange();
  }

  canUndo(): boolean {
    return this.host.started && this.host.instance.canUndo();
  }

  canRedo(): boolean {
    return this.host.started && this.host.instance.canRedo();
  }

  undo(): void {
    if (this.host.started) this.host.instance.undo();
  }

  redo(): void {
    if (this.host.started) this.host.instance.redo();
  }

  toGeoJson(): FeatureCollection {
    return toExportCollection(this.shapes(), this.style);
  }

  /** Adds shapes from GeoJSON. Returns how many were added and how many were rejected. */
  importGeoJson(collection: FeatureCollection): { added: number; rejected: number } {
    const features = toDrawFeatures(collection, this.style, this.options.defaultText());
    const results = this.host.instance.addFeatures(features);
    const added = results.filter((result) => result.valid).length;
    this.options.onChange();
    return { added, rejected: collection.features.length - added };
  }

  destroy(): void {
    this.host.destroy();
  }

  private createModes() {
    const { stroke, halo } = this.options.colors;
    const style = (feature: GeoJSONStoreFeatures): DrawStyle => shapeStyle(feature.properties, this.style);
    const color = (feature: GeoJSONStoreFeatures): HexColor => style(feature).color as HexColor;
    const vertex = {
      closingPointColor: stroke,
      closingPointOutlineColor: halo,
      closingPointWidth: 5,
      closingPointOutlineWidth: 2,
      coordinatePointColor: stroke,
      coordinatePointOutlineColor: halo,
      coordinatePointWidth: 4,
      coordinatePointOutlineWidth: 2,
    } as const;
    const polygonStyles = {
      fillColor: color,
      fillOpacity: (feature: GeoJSONStoreFeatures) => style(feature).fillOpacity,
      outlineColor: color,
      outlineWidth: (feature: GeoJSONStoreFeatures) => style(feature).width,
    };
    const editable = {
      draggable: true,
      coordinates: { draggable: true, midpoints: true, deletable: true },
    } as const;
    return [
      new TerraDrawPointMode({
        styles: {
          pointColor: color,
          pointWidth: (feature) => style(feature).markerSize / 2,
          pointOutlineColor: halo,
          pointOutlineWidth: 2,
        },
      }),
      // Text shapes are points whose label is drawn by the widget; the dot is a small drag handle.
      new TerraDrawPointMode({
        modeName: 'text',
        styles: {
          pointColor: color,
          pointWidth: 3,
          pointOpacity: 0.6,
          pointOutlineColor: halo,
          pointOutlineWidth: 1,
        },
      }),
      new TerraDrawLineStringMode({
        styles: { lineStringColor: color, lineStringWidth: (feature) => style(feature).width, ...vertex },
      }),
      new TerraDrawPolygonMode({ styles: { ...polygonStyles, ...vertex } }),
      new TerraDrawRectangleMode({ styles: polygonStyles }),
      new TerraDrawCircleMode({ styles: polygonStyles }),
      new TerraDrawFreehandMode({
        styles: { ...polygonStyles, closingPointColor: stroke, closingPointOutlineColor: halo },
      }),
      new TerraDrawSelectMode({
        flags: {
          point: { feature: { draggable: true } },
          text: { feature: { draggable: true } },
          linestring: { feature: editable },
          polygon: { feature: editable },
          freehand: { feature: { draggable: true } },
          rectangle: {
            feature: { draggable: true, coordinates: { draggable: true, resizable: 'opposite' } },
          },
          circle: {
            feature: { draggable: true, coordinates: { draggable: true, resizable: 'center-fixed' } },
          },
        },
        styles: {
          selectedPolygonColor: stroke,
          selectedPolygonOutlineColor: stroke,
          selectedPolygonFillOpacity: 0.3,
          selectedPolygonOutlineWidth: 3,
          selectedLineStringColor: stroke,
          selectedLineStringWidth: 4,
          selectedPointColor: stroke,
          selectedPointOutlineColor: halo,
          selectionPointColor: stroke,
          selectionPointOutlineColor: halo,
          midPointColor: halo,
          midPointOutlineColor: stroke,
        },
      }),
    ];
  }

  private readonly handleFinish = (id: string | number, context: { mode: string; action: string }): void => {
    if (context.action !== 'draw' || !DRAW_MODES.has(context.mode)) return;
    // New shapes keep the style (and text) they were drawn with.
    this.host.instance.updateFeatureProperties(id, {
      ...this.style,
      ...(context.mode === 'text' ? { text: this.nextText || this.options.defaultText() } : {}),
    });
    this.options.onChange();
  };

  private readonly handleChange = (): void => {
    this.options.onChange();
  };

  private readonly handleSelect = (id: string | number): void => {
    this.selectedId = id;
    this.options.onSelect(id);
  };

  private readonly handleDeselect = (): void => {
    this.selectedId = null;
    this.options.onSelect(null);
  };
}
