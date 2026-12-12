import type { RasterTileSource } from 'maplibre-gl';
import { arcgisRequest } from '@/lib/arcgis-rest';
import { trimTrailingSlash } from '@/lib/url';
import { combineLayerDefs } from '../filters';
import { addRasterLayer } from '../style-layers';
import {
  drawnSublayerIds,
  initialVisibleSublayers,
  isGroupSublayer,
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
  /** Whether `export` accepts `dynamicLayers` (per-request symbology). */
  supportsDynamicLayers?: boolean;
}

/** No sub-layer has this id: `show:-1` draws nothing, unlike an empty list (the service defaults). */
const NOTHING = '-1';

/**
 * The export `dynamicLayers` value: every drawn sub-layer in service order
 * (first on top), with its symbology override and definition expression.
 * The server ignores `layers` and `layerDefs` when this is sent.
 */
export function dynamicLayersParam(
  drawn: readonly number[],
  infos: readonly SublayerInfo[],
  drawingInfo: Readonly<Record<string, unknown>>,
  layerDefs: Readonly<Record<string, string>> | undefined,
): string {
  const byId = new Map(infos.map((info) => [info.id, info]));
  return JSON.stringify(
    drawn.map((id) => {
      const info = byId.get(id);
      return {
        id,
        source: { type: 'mapLayer', mapLayerId: id },
        ...(drawingInfo[id] ? { drawingInfo: drawingInfo[id] } : {}),
        ...(layerDefs?.[id] ? { definitionExpression: layerDefs[id] } : {}),
        // Dynamic layers do not inherit the source layer's scale range.
        ...(info?.minScale ? { minScale: info.minScale } : {}),
        ...(info?.maxScale ? { maxScale: info.maxScale } : {}),
      };
    }),
  );
}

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
    const currentLayerDefs = (): Record<string, string> | undefined =>
      combineLayerDefs(source.layerDefs, context.getFilter(), source.sublayers);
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
    // Sub-layers with a symbology override the service can draw (known once the metadata is read).
    let customSymbology: number[] = [];
    let infos: SublayerInfo[] = [];
    const tileUrl = (): string => {
      const tileParams = new URLSearchParams(params);
      if (drawn && drawn.some((id) => customSymbology.includes(id))) {
        tileParams.set(
          'dynamicLayers',
          dynamicLayersParam(drawn, infos, source.sublayerDrawingInfo ?? {}, layerDefs),
        );
      } else {
        if (drawn) tileParams.set('layers', `show:${drawn.length > 0 ? drawn.join(',') : NOTHING}`);
        if (layerDefs) tileParams.set('layerDefs', JSON.stringify(layerDefs));
      }
      // The bbox placeholder must not be URL-encoded, so it is appended verbatim.
      return `${serviceUrl}/export?${tileParams.toString()}&bbox={bbox-epsg-3857}`;
    };

    // Reading the service metadata first lets secured services ask for sign-in
    // before tiles are requested (tile requests cannot trigger a sign-in).
    try {
      const info = await arcgisRequest<MapServiceInfo>(serviceUrl, {}, context.signal);
      infos = parseSublayerInfos(info.layers);
      if (info.supportsDynamicLayers) {
        const leaves = new Set(infos.filter((entry) => !isGroupSublayer(entry)).map((entry) => entry.id));
        customSymbology = Object.keys(source.sublayerDrawingInfo ?? {})
          .map(Number)
          .filter((id) => leaves.has(id));
      }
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
            sublayers: { infos, initialVisible, customSymbology },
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
            layerDefs: layerDefs ? JSON.stringify(layerDefs) : undefined,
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
