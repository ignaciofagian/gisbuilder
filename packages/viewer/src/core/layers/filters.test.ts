import { describe, expect, it } from 'vitest';
import { combineFilterExpressions, combineLayerDefs, combineWhere, mergeLayerFilters } from './filters';

describe('combineWhere', () => {
  it('ANDs clauses, skipping empty and always-true ones', () => {
    expect(combineWhere('1=1', "STATE = 'NY'")).toBe("STATE = 'NY'");
    expect(combineWhere("STATE = 'NY'", undefined, ' ', 'POP > 5 OR POP IS NULL')).toBe(
      "(STATE = 'NY') AND (POP > 5 OR POP IS NULL)",
    );
    expect(combineWhere('1=1', '(1 = 1)', null)).toBeUndefined();
  });
});

describe('mergeLayerFilters', () => {
  it('ANDs the filters of every owner, per sub-layer too', () => {
    expect(
      mergeLayerFilters([
        { where: 'A = 1', sublayerWhere: { '2': 'B = 2' } },
        { where: 'C = 3' },
        { sublayerWhere: { '2': 'D = 4', '5': 'E = 5' } },
      ]),
    ).toEqual({ where: '(A = 1) AND (C = 3)', sublayerWhere: { '2': '(B = 2) AND (D = 4)', '5': 'E = 5' } });
  });

  it('returns null when nothing is filtered', () => {
    expect(mergeLayerFilters([])).toBeNull();
    expect(mergeLayerFilters([{ where: '1=1' }, {}])).toBeNull();
  });
});

describe('combineLayerDefs', () => {
  it('adds the filter to the configured definitions of the listed sub-layers', () => {
    expect(combineLayerDefs({ '2': 'POP > 0' }, { where: "ST = 'NY'" }, [2, 3])).toEqual({
      '2': "(POP > 0) AND (ST = 'NY')",
      '3': "ST = 'NY'",
    });
    expect(combineLayerDefs(undefined, { sublayerWhere: { '7': 'X = 1' } }, [2])).toEqual({ '7': 'X = 1' });
    expect(combineLayerDefs({ '1': 'Y = 2' }, null, undefined)).toEqual({ '1': 'Y = 2' });
    expect(combineLayerDefs(undefined, null, [1])).toBeUndefined();
  });
});

describe('combineFilterExpressions', () => {
  it('keeps the style filter and ANDs the runtime one', () => {
    const own = ['==', ['get', 'kind'], 'city'] as const;
    const extra = ['>', ['get', 'pop'], 5] as const;
    expect(combineFilterExpressions(own as never, null)).toBe(own);
    expect(combineFilterExpressions(undefined, extra as never)).toBe(extra);
    expect(combineFilterExpressions(own as never, extra as never)).toEqual(['all', own, extra]);
  });
});
