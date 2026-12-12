import type { FilterDefinition } from '@ignaciofagian/gisbuilder-config';
import { combineWhere, type LayerFilter } from '@/core/layers/filters';
import { renderWhereTemplate, type ParameterInputs } from '@/lib/where-template';

export interface FilterBuild {
  /** Combined filter per layer id (active filters of the same layer ANDed). */
  byLayer: Record<string, LayerFilter>;
  /** Parameter names with missing or invalid values, per filter id. */
  problems: Record<string, string[]>;
}

/**
 * Builds the layer filters of every applied filter. `applied` holds the
 * inputs each active filter was applied with; inactive filters are absent.
 * Filters with unusable inputs are skipped and reported in `problems`.
 */
export function buildLayerFilters(
  definitions: readonly FilterDefinition[],
  applied: Readonly<Record<string, ParameterInputs>>,
): FilterBuild {
  const byLayer: Record<string, LayerFilter> = {};
  const problems: Record<string, string[]> = {};

  for (const definition of definitions) {
    const inputs = applied[definition.id];
    if (!inputs) continue;
    const rendered = renderWhereTemplate(definition.where, definition.parameters, inputs);
    if (!rendered.ok) {
      problems[definition.id] = [...rendered.missing, ...rendered.invalid];
      continue;
    }
    const current = byLayer[definition.layerId] ?? {};
    if (definition.sublayer !== undefined) {
      const key = String(definition.sublayer);
      const sublayerWhere = { ...current.sublayerWhere };
      const combined = combineWhere(sublayerWhere[key], rendered.where);
      if (combined) sublayerWhere[key] = combined;
      byLayer[definition.layerId] = { ...current, sublayerWhere };
    } else {
      const where = combineWhere(current.where, rendered.where);
      byLayer[definition.layerId] = { ...current, ...(where ? { where } : {}) };
    }
  }
  return { byLayer, problems };
}
