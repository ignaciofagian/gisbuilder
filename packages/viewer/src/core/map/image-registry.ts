import type { MapImage } from '@ignaciofagian/gisbuilder-config';
import type { Map as MapLibreMap } from 'maplibre-gl';

/**
 * Preloads the images declared in the app config (marker symbols, patterns)
 * and adds them to the map style, again after every style change.
 */
export class ImageRegistry {
  private readonly definitions: Map<string, MapImage>;
  private readonly loaded = new Map<string, HTMLImageElement>();

  constructor(images: readonly MapImage[]) {
    this.definitions = new Map(images.map((image) => [image.id, image]));
  }

  async preload(): Promise<void> {
    await Promise.allSettled(
      [...this.definitions.values()].map(async (definition) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        if (definition.width) image.width = definition.width;
        if (definition.height) image.height = definition.height;
        image.src = definition.url;
        try {
          await image.decode();
          this.loaded.set(definition.id, image);
        } catch {
          console.warn(`Map image "${definition.id}" could not be loaded.`);
        }
      }),
    );
  }

  addAllTo(map: MapLibreMap): void {
    for (const id of this.loaded.keys()) this.addTo(map, id);
  }

  /** Adds a single image if it is known and missing. Returns whether the map now has it. */
  addTo(map: MapLibreMap, id: string): boolean {
    if (map.hasImage(id)) return true;
    const definition = this.definitions.get(id);
    const image = this.loaded.get(id);
    if (!definition || !image) return false;
    map.addImage(id, image, { pixelRatio: definition.pixelRatio, sdf: definition.sdf });
    return true;
  }
}
