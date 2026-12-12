import type { RasterTileSource } from 'maplibre-gl';
import { arcgisRequest } from '@/lib/arcgis-rest';
import { trimTrailingSlash } from '@/lib/url';
import { combineLayerDefs } from '../filters';
import { addRasterLayer } from '../style-layers';
import {
  drawnSublayerIds,
  initialVisibleSublayers,
  parseSublayerInfos,
  type ServiceLayerEntry,
  type SublayerInfo,
} from '../sublayers';
import type { IdentifiedFeature, LayerAdapter } from '../types';

interface IdentifyResponse {
  results?: Array<{ layerId: number; layerName: string; attributes: Record<string, unknown> }>;
}

interface MapServiceInfo {
  layers?: ServiceLayerEntry[];
}

/** No sub-layer has this id: `show:-1` draws nothing, unlike an empty list (the service defaults). */
const NOTHING = '-1';

/**
 * Draws a dynamic ArcGIS MapServer through its `export` operation, tiled in
 * Web Mercator. The sub-layer tree is read from the service metadata; only
 * visible leaves whose ancestors are visible are drawn and identified.
 */
export const arcgisMapImageAdapter: LayerAdapter<'arcgis-map-image'> = {
  type: 'arcgis-map-image',
  async add(context) {
    const { map, layer, sourceId } = context;
    const source = layer.source;
    const serviceUrl = trimTrailingSlash(source.url);
    // Configured definitions ANDed with the runtime filter; updated when the filter changes.
    const currentLayerDefs = (): string | undefined => {
      const defs = combineLayerDefs(source.layerDefs, context.getFilter(), source.sublayers);
      return defs ? JSON.stringify(defs) : undefined;
    };
    let layerDefs = currentLayerDefs();

    const params = new URLSearchParams({
      bboxSR: '3857',
      imageSR: '3857',
      size: `${source.tileSize},${source.tileSize}`,
      format: source.format,
      transparent: String(source.format !== 'jpg'),
      dpi: '96',
      f: 'image',
    });
    // Sub-layers to draw: the configured ids until the service tree is known.
    let drawn: readonly number[] | undefined = source.sublayers;
    const tileUrl = (): string => {
      const tileParams = new URLSearchParams(params);
      if (drawn) tileParams.set('layers', `show:${drawn.length > 0 ? drawn.join(',') : NOTHING}`);
      if (layerDefs) tileParams.set('layerDefs', layerDefs);
      // The bbox placeholder must not be URL-encoded, so it is appended verbatim.
      return `${serviceUrl}/export?${tileParams.toString()}&bbox={bbox-epsg-3857}`;
    };

    // Reading the service metadata first lets secured services ask for sign-in
    // before tiles are requested (tile requests cannot trigger a sign-in).
    let infos: SublayerInfo[] = [];
    try {
      const info = await arcgisRequest<MapServiceInfo>(serviceUrl, {}, context.signal);
      infos = parseSublayerInfos(info.layers);
    } catch (error) {
      context.reportStatus('error', error instanceof Error ? error.message : String(error));
    }
    const initialVisible = initialVisibleSublayers(infos, source.sublayers);
    if (infos.length > 0) drawn = drawnSublayerIds(infos, initialVisible);

    const styleLayerIds = addRasterLayer(context, {
      type: 'raster',
      tiles: [tileUrl()],
      tileSize: source.tileSize,
    });
    const onFilterChange = (): void => {
      layerDefs = currentLayerDefs();
      map.getSource<RasterTileSource>(sourceId)?.setTiles([tileUrl()]);
    };
    const sublayerHandle =
      infos.length > 0
        ? {
            sublayers: { infos, initialVisible },
            onSublayerVisibilityChange(visible: readonly number[]) {
              const next = drawnSublayerIds(infos, visible);
              if (drawn && next.length === drawn.length && next.every((id, index) => drawn![index] === id))
                return;
              drawn = next;
              map.getSource<RasterTileSource>(sourceId)?.setTiles([tileUrl()]);
            },
          }
        : {};

    if (!source.identify)
      return { styleLayerIds, onFilterChange, refresh: onFilterChange, ...sublayerHandle };

    return {
      styleLayerIds,
      onFilterChange,
      refresh: onFilterChange,
      ...sublayerHandle,
      async identify({ lngLat, signal }): Promise<IdentifiedFeature[]> {
        if (drawn?.length === 0) return [];
        const bounds = map.getBounds();
        const canvas = map.getCanvas();
        const response = await arcgisRequest<IdentifyResponse>(
          `${serviceUrl}/identify`,
          {
            geometry: `${lngLat.lng},${lngLat.lat}`,
            geometryType: 'esriGeometryPoint',
            sr: 4326,
            layers: drawn ? `visible:${drawn.join(',')}` : 'visible',
            layerDefs,
            tolerance: 5,
            mapExtent: [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()].join(','),
            imageDisplay: `${canvas.clientWidth},${canvas.clientHeight},96`,
            returnGeometry: false,
            returnFieldName: true,
            returnUnformattedValues: true,
          },
          signal,
        );
        return (response.results ?? []).map((result) => ({
          layerId: layer.id,
          sourceTitle: result.layerName,
          properties: result.attributes,
          popup: source.sublayerPopups?.[String(result.layerId)],
        }));
      },
    };
  },
};
