import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  TerraDraw,
  TerraDrawSessionUndoRedo,
  type GeoJSONStoreFeatures,
  type TerraDrawEventListeners,
} from 'terra-draw';
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter';

type TerraDrawMode = ConstructorParameters<typeof TerraDraw>[0]['modes'][number];

export interface TerraDrawHostOptions {
  map: MapLibreMap;
  /** Unique per widget instance; namespaces the MapLibre layers Terra Draw creates. */
  prefixId: string;
  /** Creates fresh mode instances (Terra Draw modes cannot be reused across instances). */
  createModes: () => TerraDrawMode[];
  /** Enables session-level undo/redo (`undo()`, `redo()`). */
  undoRedo?: boolean;
  /** Which snapshot features to keep when the drawing is rebuilt. Every non-guidance feature by default. */
  keepFeature?: (feature: GeoJSONStoreFeatures) => boolean;
}

type Listeners = { [K in keyof TerraDrawEventListeners]?: Set<TerraDrawEventListeners[K]> };

/**
 * Owns a Terra Draw instance on a MapLibre map. Terra Draw is created lazily
 * (so idle widgets add nothing to the map) and rebuilt with its features and
 * mode after the map style changes (basemap switches), because its layers do
 * not survive `setStyle`. Listeners are re-attached automatically.
 */
export class TerraDrawHost {
  private draw: TerraDraw | null = null;
  private readonly listeners: Listeners = {};
  private readonly options: TerraDrawHostOptions;

  constructor(options: TerraDrawHostOptions) {
    this.options = options;
    options.map.on('style.load', this.handleStyleLoad);
  }

  /** The Terra Draw instance, created on first use. */
  get instance(): TerraDraw {
    if (this.draw) return this.draw;
    const draw = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map: this.options.map, prefixId: this.options.prefixId }),
      modes: this.options.createModes(),
      ...(this.options.undoRedo ? { undoRedo: { sessionLevel: new TerraDrawSessionUndoRedo() } } : {}),
    });
    draw.start();
    this.attachListeners(draw, true);
    this.draw = draw;
    return draw;
  }

  get started(): boolean {
    return this.draw !== null;
  }

  /** Sets the mode, creating Terra Draw if needed. */
  setMode(mode: string): void {
    this.instance.setMode(mode);
  }

  /** Leaves drawing modes without creating Terra Draw. */
  setStatic(): void {
    this.draw?.setMode('static');
  }

  /** Features drawn so far (no guidance features), or none when Terra Draw was never started. */
  features(): GeoJSONStoreFeatures[] {
    if (!this.draw) return [];
    return this.draw.getSnapshot().filter(this.options.keepFeature ?? (() => true));
  }

  on<K extends keyof TerraDrawEventListeners>(event: K, callback: TerraDrawEventListeners[K]): () => void {
    const callbacks: Set<TerraDrawEventListeners[K]> = this.listeners[event] ?? new Set();
    this.listeners[event] = callbacks as Listeners[K];
    callbacks.add(callback);
    this.draw?.on(event, callback);
    return () => {
      callbacks.delete(callback);
      this.draw?.off(event, callback);
    };
  }

  destroy(): void {
    this.options.map.off('style.load', this.handleStyleLoad);
    this.stop();
  }

  private stop(): void {
    const draw = this.draw;
    if (!draw) return;
    this.draw = null;
    this.attachListeners(draw, false);
    try {
      draw.stop();
    } catch {
      // The map may already be gone (widgets unmount after the map engine).
    }
  }

  private attachListeners(draw: TerraDraw, attach: boolean): void {
    const apply = <K extends keyof TerraDrawEventListeners>(event: K): void => {
      for (const callback of this.listeners[event] ?? []) {
        if (attach) draw.on(event, callback);
        else draw.off(event, callback);
      }
    };
    (Object.keys(this.listeners) as (keyof TerraDrawEventListeners)[]).forEach(apply);
  }

  private readonly handleStyleLoad = (): void => {
    if (!this.draw) return;
    const mode = this.draw.getMode();
    const features = this.features();
    this.stop();
    const draw = this.instance;
    if (features.length > 0) draw.addFeatures(features);
    if (mode !== 'static') draw.setMode(mode);
  };
}
