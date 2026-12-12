import type { Layer } from '@ignaciofagian/gisbuilder-config';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { drawnSublayerIds, isFeatureSublayer } from '@/core/layers/sublayers';
import { operationalSourceId } from '@/core/map/ids';
import type { SublayerState } from '@/core/store/viewer-store';

/**
 * A data set the attribute table can list. Most layers are one target; a map
 * service has one per drawn feature sub-layer, a WMS layer one per layer name
 * (read through the server's WFS) and a vector tile layer one per source layer.
 */
export type TableTarget =
  | { key: string; title: string; layer: Layer; kind: 'arcgis'; sublayerId?: number }
  | { key: string; title: string; layer: Layer; kind: 'geojson' }
  | { key: string; title: string; layer: Layer; kind: 'wfs'; typeName: string }
  | { key: string; title: string; layer: Layer; kind: 'vector-tiles'; sourceLayer: string };

/** Source layers drawn by a vector tile layer, from its style layers on the map. */
export function vectorSourceLayers(
  map: MapLibreMap,
  layer: Layer,
): { sourceId: string; sourceLayer: string }[] {
  const prefix = `${operationalSourceId(layer.id)}__`;
  const seen = new Map<string, { sourceId: string; sourceLayer: string }>();
  for (const styleLayer of map.getStyle()?.layers ?? []) {
    if (
      !('source' in styleLayer) ||
      typeof styleLayer.source !== 'string' ||
      !styleLayer.source.startsWith(prefix)
    )
      continue;
    const sourceLayer = (styleLayer as { 'source-layer'?: string })['source-layer'];
    if (sourceLayer && !seen.has(sourceLayer))
      seen.set(sourceLayer, { sourceId: styleLayer.source, sourceLayer });
  }
  return [...seen.values()];
}

export interface TableTargetInput {
  layers: readonly Layer[];
  sublayers: Readonly<Record<string, SublayerState>>;
  /** Source layers of vector tile layers (see `vectorSourceLayers`). */
  sourceLayers: (layer: Layer) => readonly string[];
}

/** Every target of the given layers, in the given layer order. */
export function listTableTargets({ layers, sublayers, sourceLayers }: TableTargetInput): TableTarget[] {
  return layers.flatMap((layer): TableTarget[] => {
    const { source } = layer;
    switch (source.type) {
      case 'arcgis-feature':
        return [{ key: layer.id, title: layer.title, layer, kind: 'arcgis' }];
      case 'geojson':
        return [{ key: layer.id, title: layer.title, layer, kind: 'geojson' }];
      case 'arcgis-map-image': {
        const tree = sublayers[layer.id];
        if (!tree) return [];
        const drawn = new Set(drawnSublayerIds(tree.infos, tree.visible));
        return tree.infos
          .filter((info) => drawn.has(info.id) && isFeatureSublayer(info))
          .map((info) => ({
            key: `${layer.id}/${info.id}`,
            title: `${layer.title} / ${info.name}`,
            layer,
            kind: 'arcgis',
            sublayerId: info.id,
          }));
      }
      case 'wms':
        return source.layers.map((typeName) => ({
          key: `${layer.id}/${typeName}`,
          title: source.layers.length > 1 ? `${layer.title} / ${typeName}` : layer.title,
          layer,
          kind: 'wfs',
          typeName,
        }));
      case 'vector-style': {
        const names = sourceLayers(layer);
        return names.map((sourceLayer) => ({
          key: `${layer.id}/${sourceLayer}`,
          title: names.length > 1 ? `${layer.title} / ${sourceLayer}` : layer.title,
          layer,
          kind: 'vector-tiles',
          sourceLayer,
        }));
      }
      default:
        return [];
    }
  });
}
