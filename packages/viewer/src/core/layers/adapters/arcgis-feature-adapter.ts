import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource } from 'maplibre-gl';
import { queryFeaturesAsGeoJson } from '@/lib/arcgis-rest';
import { debounce, errorMessage, isAbortError } from '@/lib/async';
import { combineWhere } from '../filters';
import { addStyleLayers } from '../style-layers';
import type { LayerAdapter } from '../types';

const EMPTY_COLLECTION: FeatureCollection = { type: 'FeatureCollection', features: [] };

/**
 * Loads features from an ArcGIS feature layer as GeoJSON. Data is fetched
 * lazily (only once the layer becomes visible) and, with the `bbox` strategy,
 * reloaded for the visible extent after every map move.
 */
export const arcgisFeatureAdapter: LayerAdapter<'arcgis-feature'> = {
  type: 'arcgis-feature',
  add(context) {
    const { map, layer, sourceId, signal } = context;
    const source = layer.source;

    map.addSource(sourceId, {
      type: 'geojson',
      data: EMPTY_COLLECTION,
      ...(layer.attribution ? { attribution: layer.attribution } : {}),
    });
    const styleLayerIds = addStyleLayers(context, layer.style);

    let visible = layer.visible;
    let loaded = false;
    let request: AbortController | null = null;

    const load = async (): Promise<void> => {
      request?.abort();
      const current = new AbortController();
      request = current;
      context.reportStatus('loading');
      try {
        const bounds = map.getBounds();
        const { collection, truncated } = await queryFeaturesAsGeoJson(
          source.url,
          {
            where: combineWhere(source.where, context.getFilter()?.where) ?? '1=1',
            outFields: source.outFields,
            maxFeatures: source.maxFeatures,
            ...(source.loadStrategy === 'bbox'
              ? { bbox: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()] as const }
              : {}),
          },
          AbortSignal.any([signal, current.signal]),
        );
        map.getSource<GeoJSONSource>(sourceId)?.setData(collection);
        loaded = true;
        if (truncated) console.warn(`[${layer.id}] Feature limit reached; not every feature was loaded.`);
        context.reportStatus('ready');
      } catch (error) {
        if (isAbortError(error)) return;
        context.reportStatus('error', errorMessage(error));
      }
    };

    const reloadForExtent = debounce(() => {
      if (visible) void load();
    }, 300);
    if (source.loadStrategy === 'bbox') map.on('moveend', reloadForExtent);
    if (visible) void load();

    return {
      styleLayerIds,
      refresh() {
        loaded = false;
        if (visible) void load();
      },
      onFilterChange() {
        loaded = false;
        if (visible) void load();
      },
      onVisibilityChange(nextVisible) {
        visible = nextVisible;
        if (nextVisible && (!loaded || source.loadStrategy === 'bbox')) void load();
      },
      dispose() {
        request?.abort();
        reloadForExtent.cancel();
        map.off('moveend', reloadForExtent);
      },
    };
  },
};
