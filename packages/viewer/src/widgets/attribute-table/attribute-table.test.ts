import { describe, expect, it } from 'vitest';
import { inferColumns, toCellValue, type AttributeColumn } from '@/lib/table/columns';
import { toCsv } from '@/lib/table/csv';
import { boxesIntersect } from './load-features';

describe('inferColumns', () => {
  it('infers columns and types from schemaless data', () => {
    expect(
      inferColumns([
        { name: 'A', pop: 10, capital: true },
        { name: 'B', pop: null, extra: 'x' },
      ]),
    ).toEqual([
      { key: 'name', label: 'name', type: 'string' },
      { key: 'pop', label: 'pop', type: 'number' },
      { key: 'capital', label: 'capital', type: 'boolean' },
      { key: 'extra', label: 'extra', type: 'string' },
    ]);
  });

  it('uses service fields for order, aliases and types', () => {
    expect(
      inferColumns(
        [{ OBJECTID: 1, NAME: 'A', CREATED: 0 }],
        [
          { name: 'OBJECTID', type: 'esriFieldTypeOID' },
          { name: 'Shape', type: 'esriFieldTypeGeometry' },
          { name: 'NAME', alias: 'Name', type: 'esriFieldTypeString' },
          { name: 'CREATED', alias: 'Created', type: 'esriFieldTypeDate' },
          { name: 'NOT_RETURNED', type: 'esriFieldTypeString' },
        ],
      ),
    ).toEqual([
      { key: 'OBJECTID', label: 'OBJECTID', type: 'number' },
      { key: 'NAME', label: 'Name', type: 'string' },
      { key: 'CREATED', label: 'Created', type: 'date' },
    ]);
  });

  it('normalizes cell values', () => {
    expect(toCellValue(null)).toBeUndefined();
    expect(toCellValue({ a: 1 })).toBe('{"a":1}');
    expect(toCellValue(new Date(5))).toBe(5);
  });
});

describe('toCsv', () => {
  const columns: AttributeColumn[] = [
    { key: 'name', label: 'Name', type: 'string' },
    { key: 'pop', label: 'Population', type: 'number' },
    { key: 'date', label: 'Date', type: 'date' },
  ];

  it('escapes separators, quotes and line breaks', () => {
    expect(toCsv(columns, [{ name: 'Smith, "J"\nJr', pop: 3, date: undefined }])).toBe(
      'Name,Population,Date\r\n"Smith, ""J""\nJr",3,',
    );
  });

  it('writes dates as ISO strings and neutralizes formulas', () => {
    expect(toCsv(columns, [{ name: '=SUM(A1)', pop: -5, date: 0 }])).toBe(
      "Name,Population,Date\r\n'=SUM(A1),-5,1970-01-01T00:00:00.000Z",
    );
  });
});

describe('boxesIntersect', () => {
  it('detects overlapping and disjoint boxes', () => {
    expect(boxesIntersect([0, 0, 2, 2], [1, 1, 3, 3])).toBe(true);
    expect(boxesIntersect([0, 0, 1, 1], [2, 2, 3, 3])).toBe(false);
    expect(boxesIntersect([5, 5, 5, 5], [0, 0, 10, 10])).toBe(true);
  });

  it('accepts an extent crossing the antimeridian', () => {
    const extent: [number, number, number, number] = [170, 48, -140, 64];
    expect(boxesIntersect([175, 50, 175, 50], extent)).toBe(true);
    expect(boxesIntersect([-150, 60, -150, 60], extent)).toBe(true);
    expect(boxesIntersect([10, 50, 10, 50], extent)).toBe(false);
  });
});
