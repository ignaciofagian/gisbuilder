import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource, LayerSpecification, Map as MapLibreMap } from 'maplibre-gl';

/** A style layer of an overlay, without `source` (the overlay injects it). */
export type OverlayLayerSpecification = Omit<Extract<LayerSpecification, { source: string }>, 'source'>;

export interface GeoJsonOverlay {
  setData: (data: FeatureCollection) => void;
  clear: () => void;
  remove: () => void;
}

const EMPTY: FeatureCollection = { type: 'FeatureCollection', features: [] };

/**
 * Temporary GeoJSON graphics drawn above every layer (highlights, sketches).
 * Unlike operational layers they are not part of the layer list, and they are
 * re-created automatically after the map style changes (e.g. basemap switches).
 */
export function createGeoJsonOverlay(
  map: MapLibreMap,
  id: string,
  layers: readonly OverlayLayerSpecification[],
): GeoJsonOverlay {
  const sourceId = `overlay__${id}`;
  const layerIds = layers.map((layer) => `${sourceId}__${layer.id}`);
  let data = EMPTY;

  const install = (): void => {
    if (!map.getSource(sourceId)) map.addSource(sourceId, { type: 'geojson', data });
    layers.forEach((layer, index) => {
      const layerId = layerIds[index];
      if (layerId && !map.getLayer(layerId)) {
        map.addLayer({ ...layer, id: layerId, source: sourceId } as LayerSpecification);
      }
    });
  };

  install();
  map.on('style.load', install);

  return {
    setData(next) {
      data = next;
      map.getSource<GeoJSONSource>(sourceId)?.setData(next);
    },
    clear() {
      this.setData(EMPTY);
    },
    remove() {
      map.off('style.load', install);
      try {
        for (const layerId of layerIds) if (map.getLayer(layerId)) map.removeLayer(layerId);
        if (map.getSource(sourceId)) map.removeSource(sourceId);
      } catch {
        // The map was already destroyed (widgets unmount after the map engine).
      }
    },
  };
}
