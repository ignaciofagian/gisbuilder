import { describe, expect, it } from 'vitest';
import { searchWhere } from './providers';

const fields = [
  { name: 'NAME', type: 'esriFieldTypeString' },
  { name: 'PADRON', type: 'esriFieldTypeInteger' },
  { name: 'UPDATED', type: 'esriFieldTypeDate' },
];

describe('searchWhere', () => {
  it('finds text in text fields, ignoring case', () => {
    expect(searchWhere("O'Higgins", ['NAME'], fields, false)).toBe(
      "(UPPER(NAME) LIKE UPPER('%O''Higgins%'))",
    );
    expect(searchWhere('Centro', ['NAME'], fields, true)).toBe("(NAME = 'Centro')");
    expect(searchWhere('ROAD_1', ['NAME'], fields, false)).toBe(
      "(UPPER(NAME) LIKE UPPER('%ROAD\\_1%') ESCAPE '\\')",
    );
  });

  it('matches numeric fields only when the text is a number', () => {
    expect(searchWhere('1234', ['NAME', 'PADRON'], fields, false)).toBe(
      "(UPPER(NAME) LIKE UPPER('%1234%') OR PADRON = 1234)",
    );
    expect(searchWhere('Centro', ['NAME', 'PADRON'], fields, false)).toBe(
      "(UPPER(NAME) LIKE UPPER('%Centro%'))",
    );
  });

  it('skips fields that cannot match, and gives up when none can', () => {
    expect(searchWhere('Centro', ['PADRON', 'UPDATED', 'MISSING'], fields, false)).toBeNull();
  });

  it('searches every field as text when the field list is unknown', () => {
    expect(searchWhere('12', ['PADRON'], undefined, false)).toBe("(UPPER(PADRON) LIKE UPPER('%12%'))");
  });
});
