import { FilterDefinitionSchema, type FilterDefinition } from '@ignaciofagian/gisbuilder-config';
import { describe, expect, it } from 'vitest';
import { buildLayerFilters } from './layer-filters';

const define = (input: Record<string, unknown>): FilterDefinition => FilterDefinitionSchema.parse(input);

const populous = define({ id: 'populous', title: 'Populous', layerId: 'states', where: 'POP2007 > 5000000' });
const young = define({ id: 'young', title: 'Young', layerId: 'states', where: 'MED_AGE < 35' });
const named = define({
  id: 'named',
  title: 'Named',
  layerId: 'states',
  where: '{name}',
  parameters: [
    { type: 'string', name: 'name', label: 'Name', field: 'STATE_NAME', operators: ['starts-with'] },
  ],
});
const counties = define({
  id: 'counties',
  title: 'Counties',
  layerId: 'census',
  sublayer: 2,
  where: "STATE_NAME = 'Texas'",
});
const bigCounties = define({
  id: 'big',
  title: 'Big',
  layerId: 'census',
  sublayer: 2,
  where: 'POP2007 > 100000',
});
const everything = define({ id: 'all', title: 'All', layerId: 'cities', where: '1=1' });

const ALL = [populous, young, named, counties, bigCounties, everything];

describe('buildLayerFilters', () => {
  it('ANDs the active filters of each layer', () => {
    const { byLayer, problems } = buildLayerFilters(ALL, { populous: {}, young: {}, counties: {}, big: {} });
    expect(problems).toEqual({});
    expect(byLayer).toEqual({
      states: { where: '(POP2007 > 5000000) AND (MED_AGE < 35)' },
      census: { sublayerWhere: { '2': "(STATE_NAME = 'Texas') AND (POP2007 > 100000)" } },
    });
  });

  it('ignores inactive filters and always-true clauses', () => {
    const { byLayer } = buildLayerFilters(ALL, { all: {} });
    expect(byLayer).toEqual({ cities: {} });
  });

  it('renders user values and reports unusable ones', () => {
    const ok = buildLayerFilters(ALL, { named: { name: { operator: 'starts-with', value: "O'" } } });
    expect(ok.byLayer.states).toEqual({ where: "(UPPER(STATE_NAME) LIKE 'O''%' ESCAPE '\\')" });

    const missing = buildLayerFilters(ALL, { named: {}, populous: {} });
    expect(missing.problems).toEqual({ named: ['name'] });
    expect(missing.byLayer.states).toEqual({ where: 'POP2007 > 5000000' });
  });
});
