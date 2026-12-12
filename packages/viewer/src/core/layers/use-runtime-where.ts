import type { Layer } from '@ignaciofagian/gisbuilder-config';
import { useViewerStore } from '@/core/context';
import { combineWhere, mergeLayerFilters } from './filters';

/**
 * Where clause of the filters widgets put on a layer at run time (filter
 * widget, time slider...), so a widget that counts, lists or charts features
 * shows what the map shows. `undefined` when the layer is not filtered. For a
 * map image layer, give the sub-layer: filters reach only the sub-layers its
 * source lists, plus those filtered by id.
 */
export function useRuntimeWhere(layer: Layer | undefined, sublayer: number | undefined): string | undefined {
  const owners = useViewerStore((state) => (layer ? state.layerFilters[layer.id] : undefined));
  if (!layer || !owners) return undefined;
  const filter = mergeLayerFilters(Object.values(owners));
  if (!filter) return undefined;
  if (layer.source.type !== 'arcgis-map-image') return filter.where;
  if (sublayer === undefined) return undefined;
  const listed = layer.source.sublayers?.includes(sublayer) === true;
  return combineWhere(listed ? filter.where : undefined, filter.sublayerWhere?.[String(sublayer)]);
}
