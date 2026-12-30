import { featureFilter } from '@maplibre/maplibre-gl-style-spec';
import { describe, expect, it } from 'vitest';
import {
  compileWhere,
  parseWhere,
  sqlNumber,
  sqlString,
  UnsupportedWhereError,
  whereToFilterExpression,
} from './sql-where';

const ROWS = [
  { NAME: 'New York', STATE: 'NY', POP: 8_336_817, OPENED: Date.UTC(1900, 0, 1) },
  { NAME: "Coeur d'Alene", STATE: 'ID', POP: 54_628, OPENED: Date.UTC(2001, 5, 15) },
  { NAME: 'Newark', STATE: 'NJ', POP: 311_549, OPENED: null },
  { NAME: 'Albany', STATE: 'NY', POP: null, OPENED: Date.UTC(2020, 0, 1) },
];

function matching(where: string): string[] {
  const test = compileWhere(where);
  return ROWS.filter((row) => test(row)).map((row) => row.NAME);
}

/** Evaluates the MapLibre expression the same way MapLibre does. */
function matchingExpression(where: string): string[] {
  const filter = featureFilter(whereToFilterExpression(where), 'layers[0].filter');
  return ROWS.filter((row) =>
    filter.filter({ zoom: 0 }, {
      type: 1,
      properties: row as Record<string, unknown>,
      geometry: [],
    } as never),
  ).map((row) => row.NAME);
}

describe('SQL literals', () => {
  it('doubles single quotes so values cannot break out of the literal', () => {
    expect(sqlString("Coeur d'Alene")).toBe("'Coeur d''Alene'");
    expect(sqlString("x' OR 1=1 --")).toBe("'x'' OR 1=1 --'");
  });

  it('rejects non-finite numbers', () => {
    expect(sqlNumber(12.5)).toBe('12.5');
    expect(() => sqlNumber(Number.NaN)).toThrow();
    expect(() => sqlNumber(Number.POSITIVE_INFINITY)).toThrow();
  });
});

describe('compileWhere', () => {
  it.each([
    ['1=1', ['New York', "Coeur d'Alene", 'Newark', 'Albany']],
    ["STATE = 'NY'", ['New York', 'Albany']],
    ["state <> 'NY'", ["Coeur d'Alene", 'Newark']],
    ['POP > 100000', ['New York', 'Newark']],
    ['POP BETWEEN 50000 AND 400000', ["Coeur d'Alene", 'Newark']],
    ['POP NOT BETWEEN 50000 AND 400000', ['New York']],
    ["NAME LIKE 'New%'", ['New York', 'Newark']],
    ["UPPER(NAME) LIKE '%ALENE'", ["Coeur d'Alene"]],
    ["NAME NOT LIKE '%a%'", ['New York', "Coeur d'Alene"]],
    ["NAME = 'Coeur d''Alene'", ["Coeur d'Alene"]],
    ["STATE IN ('NJ', 'ID')", ["Coeur d'Alene", 'Newark']],
    ["STATE NOT IN ('NY')", ["Coeur d'Alene", 'Newark']],
    ['POP IS NULL', ['Albany']],
    ["POP IS NOT NULL AND (STATE = 'NY' OR POP < 100000)", ['New York', "Coeur d'Alene"]],
    ["NOT STATE = 'NY'", ["Coeur d'Alene", 'Newark']],
    ["OPENED >= DATE '2001-01-01'", ["Coeur d'Alene", 'Albany']],
    ["OPENED < TIMESTAMP '2001-06-15 00:00:01'", ['New York', "Coeur d'Alene"]],
  ])('%s', (where, expected) => {
    expect(matching(where)).toEqual(expected);
  });

  it('honors LIKE escape characters', () => {
    const test = compileWhere("CODE LIKE '50\\%%' ESCAPE '\\'");
    expect(test({ CODE: '50% off' })).toBe(true);
    expect(test({ CODE: '500 off' })).toBe(false);
  });

  it('rejects syntax outside the supported subset', () => {
    expect(() => parseWhere('SUBSTRING(NAME, 1, 2) = 1')).toThrow(UnsupportedWhereError);
    expect(() => parseWhere("NAME = 'unterminated")).toThrow(UnsupportedWhereError);
    expect(() => parseWhere('NAME = ')).toThrow(UnsupportedWhereError);
    expect(() => parseWhere('NAME = 1; DROP TABLE x')).toThrow(UnsupportedWhereError);
  });
});

describe('whereToFilterExpression', () => {
  it.each([
    ["STATE = 'NY'", ['New York', 'Albany']],
    ['POP > 100000', ['New York', 'Newark']],
    ['POP BETWEEN 50000 AND 400000', ["Coeur d'Alene", 'Newark']],
    ["NAME LIKE 'New%'", ['New York', 'Newark']],
    ["UPPER(NAME) LIKE '%ALENE'", ["Coeur d'Alene"]],
    ["NAME LIKE '%ar%'", ['Newark']],
    ["STATE IN ('NJ', 'ID')", ["Coeur d'Alene", 'Newark']],
    ['POP IS NULL', ['Albany']],
    ["NOT (STATE = 'NY') OR POP > 1000000", ['New York', "Coeur d'Alene", 'Newark']],
    ['100000 < POP', ['New York', 'Newark']],
    ['1=1', ['New York', "Coeur d'Alene", 'Newark', 'Albany']],
  ])('%s matches like the client-side evaluator', (where, expected) => {
    expect(matchingExpression(where)).toEqual(expected);
    expect(matching(where)).toEqual(expected);
  });

  it('rejects patterns MapLibre expressions cannot express', () => {
    expect(() => whereToFilterExpression("NAME LIKE 'N%k'")).toThrow(UnsupportedWhereError);
    expect(() => whereToFilterExpression("NAME LIKE 'N_'")).toThrow(UnsupportedWhereError);
    expect(() => whereToFilterExpression('POP > MIN_POP')).toThrow(UnsupportedWhereError);
  });
});

describe('date filters on the map', () => {
  const days = (where: string, values: unknown[]): unknown[] => {
    const filter = featureFilter(whereToFilterExpression(where), 'layers[0].filter');
    const test = compileWhere(where);
    const kept = values.filter((day) => test({ day }));
    expect(
      values.filter((day) =>
        filter.filter({ zoom: 0 }, { type: 1, properties: { day } } as unknown as Parameters<
          typeof filter.filter
        >[1]),
      ),
    ).toEqual(kept);
    return kept;
  };
  const TEXT = ['2024-01-10', '2024-01-11', '2024-01-11T08:30:00Z', '2024-01-12', null, 'unknown'];

  it.each([
    ["day >= DATE '2024-01-11'", ['2024-01-11', '2024-01-11T08:30:00Z', '2024-01-12']],
    ["day > DATE '2024-01-11'", ['2024-01-11T08:30:00Z', '2024-01-12']],
    ["day < DATE '2024-01-11'", ['2024-01-10']],
    ["day = DATE '2024-01-11'", ['2024-01-11']],
    ["day >= TIMESTAMP '2024-01-11 08:30:00'", ['2024-01-11T08:30:00Z', '2024-01-12']],
    ["day BETWEEN DATE '2024-01-10' AND DATE '2024-01-11'", ['2024-01-10', '2024-01-11']],
  ])('%s matches ISO text like the client-side evaluator', (where, expected) => {
    expect(days(where, TEXT)).toEqual(expected);
  });

  it('still matches epoch milliseconds', () => {
    const early = Date.UTC(2024, 0, 10);
    const late = Date.UTC(2024, 0, 12);
    expect(days("day >= DATE '2024-01-11'", [early, late])).toEqual([late]);
  });
});
