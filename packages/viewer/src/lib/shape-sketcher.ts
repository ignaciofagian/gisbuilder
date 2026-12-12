import type { Feature, Point, Polygon } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  TerraDrawFreehandMode,
  TerraDrawPointMode,
  TerraDrawPolygonMode,
  TerraDrawRectangleMode,
  type GeoJSONStoreFeatures,
} from 'terra-draw';
import type { DrawColors } from './draw';
import { TerraDrawHost } from './terra-draw-host';

/** Shapes a user can sketch to pick an area (spatial filters, selections). */
export type SketchShape = 'rectangle' | 'polygon' | 'freehand' | 'point';

export type SketchedFeature = Feature<Polygon | Point>;

export interface ShapeSketcherOptions {
  map: MapLibreMap;
  /** Unique per widget instance. */
  id: string;
  colors: DrawColors;
  /** Called when a shape is finished. */
  onShape: (feature: SketchedFeature, shape: SketchShape) => void;
  /** Keep the finished shape on the map (until the next one or `clear()`). Otherwise it is removed right away. */
  keepShape: boolean;
}

/**
 * One-shape-at-a-time area sketching on top of Terra Draw, for widgets that
 * need an area rather than a drawing (query spatial filter, select).
 */
export class ShapeSketcher {
  private readonly host: TerraDrawHost;
  private readonly options: ShapeSketcherOptions;
  private shape: SketchShape | null = null;

  constructor(options: ShapeSketcherOptions) {
    this.options = options;
    const { stroke, halo } = options.colors;
    const polygon = { fillColor: stroke, fillOpacity: 0.12, outlineColor: stroke, outlineWidth: 2 } as const;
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
    this.host = new TerraDrawHost({
      map: options.map,
      prefixId: `sketch-${options.id}`,
      createModes: () => [
        new TerraDrawRectangleMode({ styles: polygon }),
        new TerraDrawPolygonMode({ styles: { ...polygon, ...vertex } }),
        new TerraDrawFreehandMode({
          styles: { ...polygon, closingPointColor: stroke, closingPointOutlineColor: halo },
        }),
        new TerraDrawPointMode({
          styles: { pointColor: stroke, pointWidth: 5, pointOutlineColor: halo, pointOutlineWidth: 2 },
        }),
      ],
      keepFeature: (feature) =>
        feature.geometry.type === 'Polygon' &&
        !feature.properties.closingPoint &&
        !feature.properties.coordinatePoint,
    });
    this.host.on('finish', this.handleFinish);
  }

  get activeShape(): SketchShape | null {
    return this.shape;
  }

  start(shape: SketchShape): void {
    this.shape = shape;
    this.host.setMode(shape);
  }

  /** Stops sketching; a kept shape stays visible. */
  stop(): void {
    this.shape = null;
    this.host.setStatic();
  }

  /** Removes the shape from the map. */
  clear(): void {
    if (this.host.started) this.host.instance.clear();
  }

  destroy(): void {
    this.host.destroy();
  }

  private readonly handleFinish = (id: string | number): void => {
    const draw = this.host.instance;
    const finished = draw.getSnapshotFeature(id);
    const shape = this.shape;
    if (!finished || !shape) return;
    const { geometry } = finished;
    // Terra Draw is still dispatching the event; edit its store once it is done.
    queueMicrotask(() => {
      if (!this.host.started) return;
      const keep = this.options.keepShape && geometry.type !== 'Point';
      // Only the latest shape is kept.
      const stale = this.host.instance
        .getSnapshot()
        .map((feature: GeoJSONStoreFeatures) => feature.id)
        .filter(
          (featureId): featureId is string | number => featureId !== undefined && (featureId !== id || !keep),
        );
      if (stale.length > 0) this.host.instance.removeFeatures(stale);
    });
    if (geometry.type !== 'Polygon' && geometry.type !== 'Point') return;
    this.options.onShape({ type: 'Feature', geometry, properties: {} }, shape);
  };
}
