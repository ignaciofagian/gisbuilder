import type { MeasureTool } from '@ignaciofagian/gisbuilder-config';
import { Marker, type Map as MapLibreMap } from 'maplibre-gl';
import { TerraDraw } from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';
import { createSketchModes, sketchFeatures, type DrawColors, type SketchMode } from '@/lib/draw';
import { measureGeometry, type Measurement } from './measurement';

/** Terra Draw mode names used for each measure tool. */
const MODE_BY_TOOL: Record<MeasureTool, SketchMode> = {
  distance: 'linestring',
  area: 'polygon',
  location: 'point',
};

export interface MeasureSessionOptions {
  map: MapLibreMap;
  /** Unique per widget instance; namespaces the MapLibre layers Terra Draw creates. */
  id: string;
  colors: DrawColors;
  /** Called while drawing and when the measurement is cleared (`null`). */
  onMeasure: (measurement: Measurement | null) => void;
}

/**
 * Drawing for the measure widget, built on Terra Draw. Keeps a single
 * measurement at a time, reports it live while the user draws and shows a
 * floating label next to it. Framework agnostic, so it can be unit tested
 * and reused outside React.
 */
export class MeasureSession {
  private draw: TerraDraw | null = null;
  private tool: MeasureTool | null = null;
  private measurement: Measurement | null = null;
  private labelText: ((measurement: Measurement) => string) | null = null;
  private readonly label: Marker;
  private readonly labelElement: HTMLDivElement;
  private readonly options: MeasureSessionOptions;

  constructor(options: MeasureSessionOptions) {
    this.options = options;
    this.labelElement = document.createElement('div');
    this.labelElement.className =
      'pointer-events-none rounded-md border bg-background/95 px-2 py-0.5 text-xs font-semibold whitespace-nowrap text-foreground shadow-md tabular-nums';
    this.labelElement.setAttribute('aria-hidden', 'true');
    this.label = new Marker({ element: this.labelElement, anchor: 'bottom', offset: [0, -10] });
    // Terra Draw layers do not survive `setStyle` (basemap switches), so the drawing is rebuilt.
    options.map.on('style.load', this.handleStyleLoad);
  }

  get activeTool(): MeasureTool | null {
    return this.tool;
  }

  /** Starts drawing with a tool, clearing the previous measurement. */
  start(tool: MeasureTool): void {
    this.clear();
    this.ensureDraw().setMode(MODE_BY_TOOL[tool]);
    this.tool = tool;
  }

  /** Stops drawing but keeps the current measurement visible. */
  stop(): void {
    this.tool = null;
    this.draw?.setMode('static');
  }

  /** Removes the measurement and its label; drawing continues with the active tool. */
  clear(): void {
    this.draw?.clear();
    this.update(null);
  }

  /** Sets how labels are written (units, locale). Re-renders the current label. */
  setLabelFormatter(format: (measurement: Measurement) => string): void {
    this.labelText = format;
    this.renderLabel();
  }

  destroy(): void {
    this.options.map.off('style.load', this.handleStyleLoad);
    this.label.remove();
    this.stopDraw();
  }

  private ensureDraw(): TerraDraw {
    if (this.draw) return this.draw;
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({
        map: this.options.map,
        prefixId: `measure-${this.options.id}`,
      }),
      modes: createSketchModes(this.options.colors),
    });
    draw.start();
    draw.on('change', this.handleChange);
    this.draw = draw;
    return draw;
  }

  private stopDraw(): void {
    if (!this.draw) return;
    this.draw.off('change', this.handleChange);
    try {
      this.draw.stop();
    } catch {
      // The map may already be gone.
    }
    this.draw = null;
  }

  private readonly handleChange = (ids: (string | number)[], type: string): void => {
    const draw = this.draw;
    if (!draw) return;
    const sketches = sketchFeatures(draw.getSnapshot());
    // A new sketch replaces the previous measurement. Guidance features (vertex
    // points) are also reported as created, so only a new sketch counts.
    if (
      type === 'create' &&
      sketches.some((feature) => feature.id !== undefined && ids.includes(feature.id))
    ) {
      const staleIds = sketches
        .map((feature) => feature.id)
        .filter((id): id is string | number => id !== undefined && !ids.includes(id));
      if (staleIds.length > 0) {
        draw.removeFeatures(staleIds);
        return;
      }
    }
    const latest = sketches.at(-1);
    this.update(latest ? measureGeometry(latest.geometry) : null);
  };

  private readonly handleStyleLoad = (): void => {
    if (!this.draw) return;
    const features = sketchFeatures(this.draw.getSnapshot());
    const tool = this.tool;
    this.stopDraw();
    const draw = this.ensureDraw();
    if (features.length > 0) draw.addFeatures(features);
    if (tool) draw.setMode(MODE_BY_TOOL[tool]);
  };

  private update(measurement: Measurement | null): void {
    this.measurement = measurement;
    this.renderLabel();
    this.options.onMeasure(measurement);
  }

  private renderLabel(): void {
    const { measurement } = this;
    if (!measurement || !this.labelText) {
      this.label.remove();
      return;
    }
    this.labelElement.textContent = this.labelText(measurement);
    this.label.setLngLat(measurement.anchor);
    if (!this.label.getElement().isConnected) this.label.addTo(this.options.map);
  }
}
