import type { Feature } from 'geojson';
import type { FieldInfo } from '@/lib/arcgis-rest';

export type EditFieldType = 'string' | 'integer' | 'double' | 'date' | 'boolean';

/** An attribute the edit form can show, independent of where it comes from. */
export interface EditField {
  name: string;
  label: string;
  type: EditFieldType;
  nullable: boolean;
  maxLength?: number;
  /** Allowed values (ArcGIS coded value domain). */
  codedValues?: { code: string | number; name: string }[];
  /** Allowed numeric range (ArcGIS range domain). */
  range?: [number, number];
}

const ESRI_TYPES: Record<string, EditFieldType> = {
  esriFieldTypeString: 'string',
  esriFieldTypeGUID: 'string',
  esriFieldTypeSmallInteger: 'integer',
  esriFieldTypeInteger: 'integer',
  esriFieldTypeBigInteger: 'integer',
  esriFieldTypeSingle: 'double',
  esriFieldTypeDouble: 'double',
  esriFieldTypeDate: 'date',
  esriFieldTypeDateOnly: 'date',
};

/** Editable attribute fields of an ArcGIS layer. System fields (ids, geometry, areas) are left out. */
export function fieldsFromEsri(fields: readonly FieldInfo[], objectIdField?: string): EditField[] {
  return fields.flatMap((field): EditField[] => {
    const type = ESRI_TYPES[field.type];
    if (!type || field.editable === false || field.name === objectIdField) return [];
    const domain = field.domain;
    return [
      {
        name: field.name,
        label: field.alias || field.name,
        type,
        nullable: field.nullable !== false,
        ...(type === 'string' && field.length ? { maxLength: field.length } : {}),
        ...(domain?.type === 'codedValue' ? { codedValues: domain.codedValues } : {}),
        ...(domain?.type === 'range' ? { range: domain.range } : {}),
      },
    ];
  });
}

/** How many features are inspected to infer the fields of schemaless GeoJSON. */
const SAMPLE_SIZE = 500;

/** Fields inferred from the properties of GeoJSON features (all optional). */
export function fieldsFromFeatures(features: readonly Feature[]): EditField[] {
  const values = new Map<string, unknown[]>();
  for (const feature of features.slice(0, SAMPLE_SIZE)) {
    for (const [key, value] of Object.entries(feature.properties ?? {})) {
      if (!values.has(key)) values.set(key, []);
      if (value !== null && value !== undefined && value !== '') values.get(key)?.push(value);
    }
  }
  return [...values].flatMap(([name, samples]): EditField[] => {
    // Nested objects cannot be edited in a flat form.
    if (samples.some((value) => typeof value === 'object')) return [];
    let type: EditFieldType = 'string';
    if (samples.length > 0 && samples.every((value) => typeof value === 'number')) {
      type = samples.every((value) => Number.isInteger(value)) ? 'integer' : 'double';
    } else if (samples.length > 0 && samples.every((value) => typeof value === 'boolean')) {
      type = 'boolean';
    }
    return [{ name, label: name, type, nullable: true }];
  });
}

/** Restricts and orders fields as configured. All fields when no list is given. */
export function selectFields(
  fields: readonly EditField[],
  names: readonly string[] | undefined,
): EditField[] {
  if (!names) return [...fields];
  const byName = new Map(fields.map((field) => [field.name.toLowerCase(), field]));
  return names.flatMap((name) => {
    const field = byName.get(name.toLowerCase());
    return field ? [field] : [];
  });
}
