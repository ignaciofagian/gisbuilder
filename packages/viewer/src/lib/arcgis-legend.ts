import type { LegendItem } from '@ignaciofagian/gisbuilder-config';
import { arcgisRequest, getFeatureLayerInfo } from './arcgis-rest';
import { rendererLegendItems, type EsriDrawingInfo } from './esri-symbols';
import { trimTrailingSlash } from './url';

/*
 * Legends read from ArcGIS services: the `legend` operation of a map service
 * (the symbols exactly as the server draws them, per sub-layer) and the
 * renderer of a feature layer, which has no `legend` operation.
 */

interface LegendResponse {
  layers?: {
    layerId: number;
    layerName?: string;
    legend?: {
      label?: string;
      imageData?: string;
      contentType?: string;
      url?: string;
      width?: number;
      height?: number;
    }[];
  }[];
}

/** Legend items per sub-layer id. */
export type ServiceLegend = ReadonlyMap<number, readonly LegendItem[]>;

export function parseServiceLegend(response: LegendResponse, serviceUrl: string): ServiceLegend {
  const legend = new Map<number, LegendItem[]>();
  for (const layer of response.layers ?? []) {
    const items = (layer.legend ?? []).flatMap((entry): LegendItem[] => {
      const url = entry.imageData
        ? `data:${entry.contentType || 'image/png'};base64,${entry.imageData}`
        : entry.url
          ? `${serviceUrl}/${layer.layerId}/images/${entry.url}`
          : null;
      if (!url) return [];
      return [
        {
          label: entry.label ?? '',
          symbol: {
            type: 'image',
            url,
            ...(entry.width ? { width: entry.width } : {}),
            ...(entry.height ? { height: entry.height } : {}),
          },
        },
      ];
    });
    legend.set(layer.layerId, items);
  }
  return legend;
}

const serviceLegends = new Map<string, Promise<ServiceLegend>>();

/** The legend of every sub-layer of a map service, fetched once per service. */
export function getServiceLegend(serviceUrl: string): Promise<ServiceLegend> {
  const url = trimTrailingSlash(serviceUrl);
  let pending = serviceLegends.get(url);
  if (!pending) {
    pending = arcgisRequest<LegendResponse>(`${url}/legend`, {}).then((response) =>
      parseServiceLegend(response, url),
    );
    // A failure is not cached: the next attempt asks again.
    pending.catch(() => serviceLegends.delete(url));
    serviceLegends.set(url, pending);
  }
  return pending;
}

/** The legend of a feature layer, from its renderer. */
export async function getFeatureLayerLegend(layerUrl: string): Promise<LegendItem[]> {
  const info = await getFeatureLayerInfo(layerUrl);
  return rendererLegendItems(
    (info.drawingInfo as EsriDrawingInfo | undefined)?.renderer,
    trimTrailingSlash(layerUrl),
  );
}
