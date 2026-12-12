import type { FeatureCollection } from 'geojson';
import type { GeoJSONSource } from 'maplibre-gl';
import type { StyleLayer } from '@ignaciofagian/gisbuilder-config';
import { getFeatureLayerInfo, queryFeaturesAsGeoJson } from '@/lib/arcgis-rest';
import { debounce, errorMessage, isAbortError } from '@/lib/async';
import { rendererToStyle } from '@/lib/esri-renderer-style';
import type { EsriDrawingInfo } from '@/lib/esri-symbols';
import { labelPoints } from '@/lib/label-points';
import { addMapImages } from '@/lib/map-images';
import { scaleRangeToZoomRange } from '@/lib/scale';
import { combineWhere } from '../filters';
import { addStyleLayers, isPointLabelLayer } from '../style-layers';
import type { LayerAdapter } from '../types';

const EMPTY_COLLECTION: FeatureCollection = { type: 'FeatureCollection', features: [] };

/** Degrees covered by one screen pixel at a zoom level (512 px tiles): the generalization tolerance. */
export function pixelSizeInDegrees(zoom: number): number {
  return 360 / (512 * 2 ** zoom);
}

/**
 * Zoom past which geometry is not refined any further (about a meter per
 * pixel). Layers loaded whole are queried again each time the map zooms in
 * past their tolerance; this bounds how many times that happens.
 */
const FINEST_GENERALIZATION_ZOOM = 16;

/** Tolerance to ask for at a zoom level. */
export function generalizationFor(zoom: number): number {
  return pixelSizeInDegrees(Math.min(zoom, FINEST_GENERALIZATION_ZOOM));
}

/**
 * The layer's own style, or the service renderer translated to MapLibre
 * (with the service's scale range) when the config has no style.
 */
async function resolveStyle(
  url: string,
  style: readonly StyleLayer[],
  imagePrefix: string,
  map: Parameters<typeof addMapImages>[0],
  signal: AbortSignal,
): Promise<{ style: readonly StyleLayer[]; removeImages?: () => void }> {
  if (style.length > 0) return { style };
  const info = await getFeatureLayerInfo(url, signal);
  const translated = rendererToStyle(info.drawingInfo as EsriDrawingInfo | undefined, info.geometryType, {
    imagePrefix,
    baseUrl: url,
  });
  const { minZoom, maxZoom } = scaleRangeToZoomRange(info.minScale, info.maxScale);
  const ranged = translated.style.map((styleLayer) => ({
    ...styleLayer,
    ...(minZoom !== undefined ? { minzoom: minZoom } : {}),
    ...(maxZoom !== undefined ? { maxzoom: maxZoom } : {}),
  }));
  const removeImages = await addMapImages(map, translated.images, signal);
  return { style: ranged, removeImages };
}

/**
 * Loads features from an ArcGIS feature layer as GeoJSON. Data is fetched
 * lazily (only once the layer becomes visible) and, with the `bbox` strategy,
 * reloaded for the visible extent after every map move. Layers without a
 * style are drawn with the service renderer.
 */
export const arcgisFeatureAdapter: LayerAdapter<'arcgis-feature'> = {
  type: 'arcgis-feature',
  async add(context) {
    const { map, layer, sourceId, signal } = context;
    const source = layer.source;

    const { style, removeImages } = await resolveStyle(
      source.url,
      layer.style,
      `${sourceId}::symbol-`,
      map,
      signal,
    );
    map.addSource(sourceId, {
      type: 'geojson',
      data: EMPTY_COLLECTION,
      ...(layer.attribution ? { attribution: layer.attribution } : {}),
    });
    // Labels are drawn from one point per feature, so polygons are labeled once.
    const labelSourceId = `${sourceId}__labels`;
    const hasLabels = style.some(isPointLabelLayer);
    if (hasLabels) map.addSource(labelSourceId, { type: 'geojson', data: EMPTY_COLLECTION });
    const styleLayerIds = addStyleLayers(context, style, (styleLayer) =>
      hasLabels && isPointLabelLayer(styleLayer) ? labelSourceId : sourceId,
    );

    let visible = layer.visible;
    let loaded = false;
    /**
     * Tolerance of the last load (0 at full resolution, as for points). Zooming
     * in well past it calls for finer geometry. Set when a load starts, so a
     * failing load is not retried on every move.
     */
    let requestedOffset = 0;
    let request: AbortController | null = null;

    const load = async (): Promise<void> => {
      request?.abort();
      const current = new AbortController();
      request = current;
      context.reportStatus('loading');
      try {
        const bounds = map.getBounds();
        const maxAllowableOffset = generalizationFor(map.getZoom());
        requestedOffset = maxAllowableOffset;
        const { collection, truncated, generalizedBy } = await queryFeaturesAsGeoJson(
          source.url,
          {
            where: combineWhere(source.where, context.getFilter()?.where) ?? '1=1',
            outFields: source.outFields,
            maxFeatures: source.maxFeatures,
            maxAllowableOffset,
            ...(source.loadStrategy === 'bbox'
              ? { bbox: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()] as const }
              : {}),
          },
          AbortSignal.any([signal, current.signal]),
        );
        map.getSource<GeoJSONSource>(sourceId)?.setData(collection);
        if (hasLabels) map.getSource<GeoJSONSource>(labelSourceId)?.setData(labelPoints(collection));
        loaded = true;
        // Points and full-resolution data never need reloading for detail.
        if (current === request) requestedOffset = generalizedBy ?? 0;
        if (truncated) console.warn(`[${layer.id}] Feature limit reached; not every feature was loaded.`);
        context.reportStatus('ready');
      } catch (error) {
        if (isAbortError(error)) return;
        context.reportStatus('error', errorMessage(error));
      }
    };

    const reloadForExtent = debounce(() => {
      if (!visible) return;
      // Layers loaded whole only need finer geometry once zoomed well past it.
      const tooCoarse = generalizationFor(map.getZoom()) < requestedOffset / 2;
      if (source.loadStrategy === 'bbox' || (loaded && tooCoarse)) void load();
    }, 300);
    map.on('moveend', reloadForExtent);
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
        removeImages?.();
        request?.abort();
        reloadForExtent.cancel();
        map.off('moveend', reloadForExtent);
      },
    };
  },
};
