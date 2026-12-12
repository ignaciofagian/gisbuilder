import type { RasterTileSource } from 'maplibre-gl';
import { arcgisRequest } from '@/lib/arcgis-rest';
import { trimTrailingSlash } from '@/lib/url';
import { combineLayerDefs } from '../filters';
import { addRasterLayer } from '../style-layers';
import type { IdentifiedFeature, LayerAdapter } from '../types';

interface IdentifyResponse {
  results?: Array<{ layerId: number; layerName: string; attributes: Record<string, unknown> }>;
}

/** Draws a dynamic ArcGIS MapServer through its `export` operation, tiled in Web Mercator. */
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
    if (source.sublayers) params.set('layers', `show:${source.sublayers.join(',')}`);
    const tileUrl = (): string => {
      const tileParams = new URLSearchParams(params);
      if (layerDefs) tileParams.set('layerDefs', layerDefs);
      // The bbox placeholder must not be URL-encoded, so it is appended verbatim.
      return `${serviceUrl}/export?${tileParams.toString()}&bbox={bbox-epsg-3857}`;
    };

    // Reading the service metadata first lets secured services ask for sign-in
    // before tiles are requested (tile requests cannot trigger a sign-in).
    try {
      await arcgisRequest(serviceUrl, {}, context.signal);
    } catch (error) {
      context.reportStatus('error', error instanceof Error ? error.message : String(error));
    }

    const styleLayerIds = addRasterLayer(context, {
      type: 'raster',
      tiles: [tileUrl()],
      tileSize: source.tileSize,
    });
    const onFilterChange = (): void => {
      layerDefs = currentLayerDefs();
      map.getSource<RasterTileSource>(sourceId)?.setTiles([tileUrl()]);
    };

    if (!source.identify) return { styleLayerIds, onFilterChange, refresh: onFilterChange };

    return {
      styleLayerIds,
      onFilterChange,
      refresh: onFilterChange,
      async identify({ lngLat, signal }): Promise<IdentifiedFeature[]> {
        const bounds = map.getBounds();
        const canvas = map.getCanvas();
        const response = await arcgisRequest<IdentifyResponse>(
          `${serviceUrl}/identify`,
          {
            geometry: `${lngLat.lng},${lngLat.lat}`,
            geometryType: 'esriGeometryPoint',
            sr: 4326,
            layers: source.sublayers ? `visible:${source.sublayers.join(',')}` : 'visible',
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
