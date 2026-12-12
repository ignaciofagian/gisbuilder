import type { Geometry } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  TerraDraw,
  TerraDrawSelectMode,
  TerraDrawSessionUndoRedo,
  type GeoJSONStoreFeatures,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import { createSketchModes, sketchFeatures, type DrawColors, type SketchMode } from '@/lib/draw';
import { EditError } from './errors';

export interface EditSessionState {
  /** A sketch exists (being drawn or ready to be edited). */
  hasSketch: boolean;
  /** The sketch is still being drawn (not finished yet). */
  drawing: boolean;
  canUndo: boolean;
}

export interface EditSessionOptions {
  map: MapLibreMap;
  /** Unique per widget instance; namespaces the MapLibre layers Terra Draw creates. */
  id: string;
  colors: DrawColors;
  snapping: boolean;
  onStateChange: (state: EditSessionState) => void;
}

const SELECT_MODE = 'select';

/** Vertex editing allowed on the sketch once it is selected. */
function editFlags(snapping: boolean) {
  const coordinates = {
    midpoints: true,
    draggable: true,
    deletable: true,
    ...(snapping ? { snappable: true } : {}),
  };
  return {
    point: { feature: { draggable: true } },
    linestring: { feature: { draggable: true, coordinates } },
    polygon: { feature: { draggable: true, coordinates } },
  };
}

/**
 * Geometry editing for the edit widget, built on Terra Draw (the same
 * drawing engine as the measure widget). It holds one sketch at a time: a new
 * feature being drawn, or a copy of an existing feature with draggable,
 * insertable and deletable vertices. Changes can be undone until saved.
 */
export class EditSession {
  private draw: TerraDraw | null = null;
  private sketchId: string | number | null = null;
  private drawing = false;
  private readonly options: EditSessionOptions;

  constructor(options: EditSessionOptions) {
    this.options = options;
  }

  /** Starts following the map style. Paired with `disconnect`; can be called again afterwards. */
  connect(): void {
    this.options.map.on('style.load', this.handleStyleLoad);
  }

  /** Starts drawing a new feature, replacing any current sketch. */
  create(mode: SketchMode): void {
    const draw = this.ensureDraw();
    this.discardSketch();
    this.drawing = true;
    draw.setMode(mode);
    this.emit();
  }

  /** Loads an existing geometry as an editable sketch. */
  edit(geometry: Geometry): void {
    const draw = this.ensureDraw();
    this.discardSketch();
    const mode = modeOfGeometry(geometry);
    if (!mode) {
      throw new EditError('geometryNotEditable', `${geometry.type} geometries cannot be edited`, {
        type: geometry.type,
      });
    }
    const id = crypto.randomUUID();
    const [result] = draw.addFeatures([
      { type: 'Feature', id, geometry, properties: { mode } } as GeoJSONStoreFeatures,
    ]);
    if (result && !result.valid) {
      throw result.reason
        ? new Error(result.reason)
        : new EditError('geometryInvalid', 'The geometry cannot be edited');
    }
    this.sketchId = id;
    this.drawing = false;
    draw.setMode(SELECT_MODE);
    draw.selectFeature(id);
    draw.clearUndoRedoHistory();
    this.emit();
  }

  /** The current sketch geometry, or null when there is none. */
  geometry(): Geometry | null {
    if (!this.draw || this.sketchId === null) return null;
    return (this.draw.getSnapshotFeature(this.sketchId)?.geometry as Geometry | undefined) ?? null;
  }

  undo(): void {
    this.draw?.undo();
    this.syncSketch();
  }

  /** Removes the sketch and stops drawing. */
  clear(): void {
    this.discardSketch();
    this.drawing = false;
    this.draw?.setMode('static');
    this.emit();
  }

  /** Removes the sketch and every map resource of the session. */
  disconnect(): void {
    this.options.map.off('style.load', this.handleStyleLoad);
    this.stopDraw();
    this.sketchId = null;
    this.drawing = false;
  }

  private ensureDraw(): TerraDraw {
    if (this.draw) return this.draw;
    const { stroke } = this.options.colors;
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map: this.options.map, prefixId: `edit-${this.options.id}` }),
      modes: [
        ...createSketchModes(this.options.colors, { snapping: this.options.snapping }),
        new TerraDrawSelectMode({
          flags: editFlags(this.options.snapping),
          // The sketch stays selected: clicking elsewhere must not drop the edit.
          allowManualDeselection: false,
          styles: {
            selectedPolygonColor: stroke,
            selectedPolygonOutlineColor: stroke,
            selectedPolygonFillOpacity: 0.2,
            selectedLineStringColor: stroke,
            selectedPointColor: stroke,
            selectionPointColor: stroke,
            midPointColor: stroke,
          },
        }),
      ],
      undoRedo: { sessionLevel: new TerraDrawSessionUndoRedo() },
    });
    draw.start();
    draw.on('finish', this.handleFinish);
    draw.on('change', this.handleChange);
    draw.on('history', this.handleHistory);
    this.draw = draw;
    return draw;
  }

  private stopDraw(): void {
    if (!this.draw) return;
    this.draw.off('finish', this.handleFinish);
    this.draw.off('change', this.handleChange);
    this.draw.off('history', this.handleHistory);
    try {
      this.draw.stop();
    } catch {
      // The map may already be gone.
    }
    this.draw = null;
  }

  private discardSketch(): void {
    this.draw?.clear();
    this.draw?.clearUndoRedoHistory();
    this.sketchId = null;
  }

  /** A new feature was completed: switch to vertex editing so it can be refined before saving. */
  private readonly handleFinish = (id: string | number, context: { mode: string }): void => {
    const draw = this.draw;
    if (!draw || !this.drawing || context.mode === SELECT_MODE) return;
    this.sketchId = id;
    this.drawing = false;
    draw.setMode(SELECT_MODE);
    draw.selectFeature(id);
    this.emit();
  };

  private readonly handleChange = (): void => this.syncSketch();

  private readonly handleHistory = (): void => this.emit();

  /** Keeps track of the sketch after undo (it may have been removed or re-created). */
  private syncSketch(): void {
    if (!this.draw) return;
    const sketches = sketchFeatures(this.draw.getSnapshot());
    if (this.sketchId !== null && !sketches.some((feature) => feature.id === this.sketchId)) {
      this.sketchId = sketches.at(-1)?.id ?? null;
    }
    this.emit();
  }

  private readonly handleStyleLoad = (): void => {
    if (!this.draw) return;
    // Terra Draw layers do not survive `setStyle` (basemap switches), so the session is rebuilt.
    const geometry = this.geometry();
    const drawing = this.drawing;
    this.stopDraw();
    this.sketchId = null;
    if (geometry && !drawing) this.edit(geometry);
    else this.clear();
  };

  private emit(): void {
    const draw = this.draw;
    this.options.onStateChange({
      hasSketch: this.sketchId !== null || this.drawing,
      drawing: this.drawing,
      canUndo: draw ? draw.canUndo() : false,
    });
  }
}

function modeOfGeometry(geometry: Geometry): SketchMode | null {
  switch (geometry.type) {
    case 'Point':
      return 'point';
    case 'LineString':
      return 'linestring';
    case 'Polygon':
      return 'polygon';
    default:
      return null;
  }
}
