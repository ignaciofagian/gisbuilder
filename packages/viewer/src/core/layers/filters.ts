import type { FilterSpecification } from 'maplibre-gl';

/**
 * A runtime attribute filter on an operational layer (e.g. set by the filter
 * widget). It narrows the layer on top of what its config already defines
 * (`where`, `layerDefs`, style filters), and is not part of the app config.
 */
export interface LayerFilter {
  /**
   * SQL where clause (ArcGIS standardized SQL). Applied to `arcgis-feature`
   * layers as an extra `where`, to `geojson` layers as a MapLibre filter (a
   * SQL subset, see `lib/sql-where.ts`), and to every sub-layer listed in the
   * source of an `arcgis-map-image` layer through `layerDefs`.
   */
  where?: string;
  /** Where clauses for specific sub-layers of an `arcgis-map-image` layer, keyed by sub-layer id. */
  sublayerWhere?: Readonly<Record<string, string>>;
}

/** Filters per owner (e.g. widget id), so several widgets can filter the same layer. */
export type LayerFiltersByOwner = Readonly<Record<string, LayerFilter>>;

const ALWAYS_TRUE = /^\s*\(?\s*1\s*=\s*1\s*\)?\s*$/;

/** ANDs where clauses, skipping empty and always-true parts. `undefined` when nothing remains. */
export function combineWhere(...clauses: readonly (string | undefined | null)[]): string | undefined {
  const parts = clauses
    .map((clause) => clause?.trim())
    .filter((clause): clause is string => !!clause && !ALWAYS_TRUE.test(clause));
  if (parts.length === 0) return undefined;
  if (parts.length === 1) return parts[0];
  return parts.map((part) => `(${part})`).join(' AND ');
}

/** ANDs every owner's filter into one. `null` when the result filters nothing. */
export function mergeLayerFilters(filters: readonly LayerFilter[]): LayerFilter | null {
  const where = combineWhere(...filters.map((filter) => filter.where));
  const sublayerIds = new Set(filters.flatMap((filter) => Object.keys(filter.sublayerWhere ?? {})));
  const sublayerWhere: Record<string, string> = {};
  for (const id of sublayerIds) {
    const combined = combineWhere(...filters.map((filter) => filter.sublayerWhere?.[id]));
    if (combined) sublayerWhere[id] = combined;
  }
  if (!where && Object.keys(sublayerWhere).length === 0) return null;
  return { ...(where ? { where } : {}), ...(Object.keys(sublayerWhere).length > 0 ? { sublayerWhere } : {}) };
}

/**
 * `layerDefs` of a map image layer: the configured definitions ANDed with the
 * filter. A filter-wide `where` applies to each of `sublayers`.
 */
export function combineLayerDefs(
  configured: Readonly<Record<string, string>> | undefined,
  filter: LayerFilter | null | undefined,
  sublayers: readonly number[] | undefined,
): Record<string, string> | undefined {
  const ids = new Set([
    ...Object.keys(configured ?? {}),
    ...Object.keys(filter?.sublayerWhere ?? {}),
    ...(filter?.where ? (sublayers ?? []).map(String) : []),
  ]);
  const result: Record<string, string> = {};
  for (const id of ids) {
    const combined = combineWhere(
      configured?.[id],
      filter?.where && sublayers?.map(String).includes(id) ? filter.where : undefined,
      filter?.sublayerWhere?.[id],
    );
    if (combined) result[id] = combined;
  }
  return Object.keys(result).length > 0 ? result : undefined;
}

/** ANDs a style layer's own filter with a runtime filter expression. */
export function combineFilterExpressions(
  own: FilterSpecification | undefined,
  extra: FilterSpecification | null | undefined,
): FilterSpecification | undefined {
  if (!extra) return own;
  if (!own) return extra;
  return ['all', own, extra] as FilterSpecification;
}
