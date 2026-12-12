import type { Layer } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import { queryExtent } from '@/lib/arcgis-rest';
import { boundsOf, type BoundingBox } from '@/lib/geometry';
import { trimTrailingSlash } from '@/lib/url';
import { combineWhere } from './filters';
import { isFeatureSublayer, leafSublayerIds, type SublayerInfo } from './sublayers';

/** Map service sub-layers asked for their extent at most, when zooming to a group. */
const MAX_EXTENT_REQUESTS = 25;

/** The box covering every given box, or `null` when there is none. */
export function unionBoxes(boxes: readonly (BoundingBox | null | undefined)[]): BoundingBox | null {
  const present = boxes.filter((box): box is BoundingBox => Boolean(box));
  if (present.length === 0) return null;
  return [
    Math.min(...present.map((box) => box[0])),
    Math.min(...present.map((box) => box[1])),
    Math.max(...present.map((box) => box[2])),
    Math.max(...present.map((box) => box[3])),
  ];
}

/** Whether `layerExtent` can compute an extent for the layer's source type. */
export function canZoomToLayer(layer: Layer): boolean {
  return ['arcgis-feature', 'arcgis-map-image', 'geojson'].includes(layer.source.type);
}

export interface LayerExtentOptions {
  /** A map service sub-layer (leaf or group); the whole service when omitted. */
  sublayerId?: number;
  /** The service's sub-layer tree, needed for map service layers. */
  sublayers?: readonly SublayerInfo[];
  /** Features currently loaded for GeoJSON layers. */
  getFeatures?: () => Promise<FeatureCollection | null>;
  signal?: AbortSignal;
}

/**
 * Extent of a layer's data in WGS84. ArcGIS layers ask the server
 * (`returnExtentOnly`, which reprojects); a map service group or the whole
 * service is the union of its feature sub-layers. `null` when unknown.
 */
export async function layerExtent(
  layer: Layer,
  options: LayerExtentOptions = {},
): Promise<BoundingBox | null> {
  const { source } = layer;
  switch (source.type) {
    case 'arcgis-feature':
      return queryExtent(source.url, combineWhere(source.where, undefined) ?? '1=1', options.signal);
    case 'arcgis-map-image': {
      const infos = options.sublayers ?? [];
      const roots =
        options.sublayerId !== undefined
          ? [options.sublayerId]
          : infos.filter((info) => info.parentId === null).map((info) => info.id);
      const byId = new Map(infos.map((info) => [info.id, info]));
      const leaves = [...new Set(roots.flatMap((id) => leafSublayerIds(infos, id)))]
        .filter((id) => {
          const info = byId.get(id);
          return info !== undefined && isFeatureSublayer(info);
        })
        .slice(0, MAX_EXTENT_REQUESTS);
      const serviceUrl = trimTrailingSlash(source.url);
      const settled = await Promise.allSettled(
        leaves.map((id) =>
          queryExtent(`${serviceUrl}/${id}`, source.layerDefs?.[String(id)] ?? '1=1', options.signal),
        ),
      );
      return unionBoxes(settled.map((result) => (result.status === 'fulfilled' ? result.value : null)));
    }
    case 'geojson': {
      const data = await options.getFeatures?.();
      return data && data.features.length > 0 ? boundsOf(data) : null;
    }
    default:
      return null;
  }
}
