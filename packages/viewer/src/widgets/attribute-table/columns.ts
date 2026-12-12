import type { FieldInfo } from '@/lib/arcgis-rest';

export type ColumnType = 'string' | 'number' | 'date' | 'boolean';

export interface AttributeColumn {
  key: string;
  label: string;
  type: ColumnType;
}

/** A primitive cell value the table can sort, filter and export. */
export type CellValue = string | number | boolean | undefined;

const NUMBER_FIELD_TYPES = new Set([
  'esriFieldTypeOID',
  'esriFieldTypeSmallInteger',
  'esriFieldTypeInteger',
  'esriFieldTypeBigInteger',
  'esriFieldTypeSingle',
  'esriFieldTypeDouble',
]);
const DATE_FIELD_TYPES = new Set([
  'esriFieldTypeDate',
  'esriFieldTypeDateOnly',
  'esriFieldTypeTimestampOffset',
]);
const HIDDEN_FIELD_TYPES = new Set([
  'esriFieldTypeGeometry',
  'esriFieldTypeBlob',
  'esriFieldTypeRaster',
  'esriFieldTypeXML',
]);

/** How many rows are inspected to infer columns of schemaless data. */
const SAMPLE_SIZE = 1000;

function columnTypeOfField(field: FieldInfo): ColumnType {
  if (NUMBER_FIELD_TYPES.has(field.type)) return 'number';
  if (DATE_FIELD_TYPES.has(field.type)) return 'date';
  return 'string';
}

function inferType(values: readonly unknown[]): ColumnType {
  const present = values.filter((value) => value !== null && value !== undefined && value !== '');
  if (present.length === 0) return 'string';
  if (present.every((value) => typeof value === 'number')) return 'number';
  if (present.every((value) => typeof value === 'boolean')) return 'boolean';
  return 'string';
}

/**
 * Columns of a table of feature attributes. Service field definitions win
 * (order, aliases and types); otherwise columns are inferred from the data.
 */
export function inferColumns(
  rows: readonly Record<string, unknown>[],
  fields?: readonly FieldInfo[],
): AttributeColumn[] {
  const sample = rows.slice(0, SAMPLE_SIZE);
  if (fields && fields.length > 0) {
    const present = new Set(sample.flatMap((row) => Object.keys(row)));
    return fields
      .filter((field) => !HIDDEN_FIELD_TYPES.has(field.type))
      .filter((field) => sample.length === 0 || present.has(field.name))
      .map((field) => ({
        key: field.name,
        label: field.alias || field.name,
        type: columnTypeOfField(field),
      }));
  }

  const keys = new Set<string>();
  for (const row of sample) for (const key of Object.keys(row)) keys.add(key);
  return [...keys].map((key) => ({ key, label: key, type: inferType(sample.map((row) => row[key])) }));
}

/** Normalizes an attribute into a value the table can sort and search. */
export function toCellValue(value: unknown): CellValue {
  if (value === null || value === undefined) return undefined;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.getTime();
  return JSON.stringify(value);
}
