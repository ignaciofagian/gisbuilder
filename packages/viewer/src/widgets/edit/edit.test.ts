import type { FeatureCollection, Polygon } from 'geojson';
import { describe, expect, it } from 'vitest';
import { createViewerI18n, widgetNamespace } from '@/core/i18n/i18n';
import {
  buildApplyEditsParams,
  checkApplyEditsResponse,
  fromEsriGeometry,
  serviceEditCapabilities,
  toEsriGeometry,
} from './esri';
import { fieldsFromEsri, fieldsFromFeatures, selectFields, type EditField } from './fields';
import { buildFormSchema, toFormValues } from './form-schema';
import en from './nls/en.json';
import { ensureFeatureIds, nextFeatureId, removeFeature, upsertFeature } from './geojson-edits';
import { esriTemplates, modesOfFeatures } from './templates';

describe('GeoJSON <-> Esri JSON', () => {
  it('converts points in WGS84', () => {
    expect(toEsriGeometry({ type: 'Point', coordinates: [-56.16, -34.9] })).toEqual({
      x: -56.16,
      y: -34.9,
      spatialReference: { wkid: 4326 },
    });
  });

  it('converts polygons to clockwise Esri rings and back', () => {
    const polygon: Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
          [0, 0],
        ],
      ],
    };
    const esri = toEsriGeometry(polygon) as { rings: number[][][]; spatialReference: { wkid: number } };
    expect(esri.spatialReference.wkid).toBe(4326);
    // Esri outer rings are clockwise: the second vertex goes "up" from the origin.
    expect(esri.rings[0]?.[1]).toEqual([0, 1]);
    const back = fromEsriGeometry(esri) as Polygon;
    expect(back.type).toBe('Polygon');
    expect(back.coordinates[0]).toHaveLength(5);
  });

  it('converts lines to polylines', () => {
    expect(
      toEsriGeometry({
        type: 'LineString',
        coordinates: [
          [0, 0],
          [1, 1],
        ],
      }),
    ).toMatchObject({
      paths: [
        [
          [0, 0],
          [1, 1],
        ],
      ],
    });
  });
});

describe('applyEdits payload', () => {
  it('serializes only the requested operations', () => {
    expect(
      buildApplyEditsParams({
        adds: [
          { geometry: toEsriGeometry({ type: 'Point', coordinates: [1, 2] }), attributes: { NAME: 'A' } },
        ],
        deletes: [3, 4],
      }),
    ).toEqual({
      rollbackOnFailure: 'true',
      adds: '[{"geometry":{"x":1,"y":2,"spatialReference":{"wkid":4326}},"attributes":{"NAME":"A"}}]',
      deletes: '3,4',
    });
  });

  it('reports failed edits and returns added ids', () => {
    expect(checkApplyEditsResponse({ addResults: [{ objectId: 7, success: true }] })).toEqual({
      addedIds: [7],
    });
    expect(() =>
      checkApplyEditsResponse({
        updateResults: [{ success: false, error: { code: 1000, description: 'Field is not editable' } }],
      }),
    ).toThrow('Field is not editable');
  });

  it('reads editing capabilities', () => {
    expect(serviceEditCapabilities('Query,Create,Update')).toEqual({
      create: true,
      update: true,
      delete: false,
    });
    expect(serviceEditCapabilities('Query,Editing')).toEqual({ create: true, update: true, delete: true });
    expect(serviceEditCapabilities('Map,Query,Data')).toEqual({
      create: false,
      update: false,
      delete: false,
    });
  });
});

describe('fields', () => {
  it('keeps editable ArcGIS fields with their domains', () => {
    const fields = fieldsFromEsri(
      [
        { name: 'OBJECTID', type: 'esriFieldTypeOID', editable: false },
        { name: 'Shape__Area', type: 'esriFieldTypeDouble', editable: false },
        { name: 'NAME', alias: 'Name', type: 'esriFieldTypeString', length: 20, nullable: false },
        {
          name: 'KIND',
          type: 'esriFieldTypeSmallInteger',
          domain: { type: 'codedValue', codedValues: [{ code: 1, name: 'Park' }] },
        },
        { name: 'SHAPE', type: 'esriFieldTypeGeometry' },
      ],
      'OBJECTID',
    );
    expect(fields.map((field) => field.name)).toEqual(['NAME', 'KIND']);
    expect(fields[0]).toMatchObject({ label: 'Name', type: 'string', nullable: false, maxLength: 20 });
    expect(fields[1]?.codedValues).toEqual([{ code: 1, name: 'Park' }]);
  });

  it('infers fields from GeoJSON properties', () => {
    const fields = fieldsFromFeatures([
      {
        type: 'Feature',
        geometry: null as never,
        properties: { name: 'A', pop: 10, area: 1.5, ok: true, meta: { a: 1 } },
      },
    ]);
    expect(fields.map((field) => [field.name, field.type])).toEqual([
      ['name', 'string'],
      ['pop', 'integer'],
      ['area', 'double'],
      ['ok', 'boolean'],
    ]);
    expect(selectFields(fields, ['POP', 'missing', 'name']).map((field) => field.name)).toEqual([
      'pop',
      'name',
    ]);
  });
});

describe('form schema', () => {
  const fields: EditField[] = [
    { name: 'name', label: 'Name', type: 'string', nullable: false, maxLength: 5 },
    { name: 'count', label: 'Count', type: 'integer', nullable: true, range: [0, 10] },
    { name: 'ratio', label: 'Ratio', type: 'double', nullable: true },
    { name: 'when', label: 'When', type: 'date', nullable: true },
    { name: 'open', label: 'Open', type: 'boolean', nullable: true },
    {
      name: 'kind',
      label: 'Kind',
      type: 'integer',
      nullable: true,
      codedValues: [{ code: 1, name: 'Park' }],
    },
  ];
  const i18n = createViewerI18n('en');
  i18n.addResourceBundle('en', widgetNamespace('edit'), en);
  const schema = buildFormSchema(fields, i18n.getFixedT('en', widgetNamespace('edit')));

  it('converts valid values to typed attributes', () => {
    expect(
      schema.parse({ name: ' Ana ', count: '3', ratio: '0,5', when: '2024-02-01', open: true, kind: '1' }),
    ).toEqual({ name: 'Ana', count: 3, ratio: 0.5, when: Date.UTC(2024, 1, 1), open: true, kind: 1 });
  });

  it('turns empty optional values into null', () => {
    expect(schema.parse({ name: 'A', count: '', ratio: '', when: '', open: false, kind: '' })).toMatchObject({
      count: null,
      ratio: null,
      when: null,
      kind: null,
    });
  });

  it('reports invalid values per field', () => {
    const result = schema.safeParse({ name: '', count: '2.5', ratio: 'x', when: '', open: false, kind: '9' });
    expect(result.success).toBe(false);
    if (result.success) return;
    const messages = Object.fromEntries(
      result.error.issues.map((issue) => [issue.path.join('.'), issue.message]),
    );
    expect(messages).toEqual({
      name: 'Name is required',
      count: 'Enter a whole number',
      ratio: 'Enter a number',
      kind: 'Choose one of the listed values',
    });
    expect(
      schema.safeParse({ name: 'Too long', count: '11', ratio: '', when: '', open: false, kind: '' }).success,
    ).toBe(false);
  });

  it('builds initial form values from attributes', () => {
    expect(toFormValues(fields, { NAME: 'A', count: 2, when: Date.UTC(2024, 1, 1), open: null })).toEqual({
      name: 'A',
      count: '2',
      ratio: '',
      when: '2024-02-01',
      open: false,
      kind: '',
    });
  });
});

describe('in-memory GeoJSON edits', () => {
  const collection: FeatureCollection = {
    type: 'FeatureCollection',
    features: [
      { type: 'Feature', id: 'a', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [1, 1] }, properties: {} },
    ],
  };

  it('assigns integer ids MapLibre can report back', () => {
    const withIds = ensureFeatureIds(collection);
    expect(withIds.features.map((feature) => feature.id)).toEqual([1, 2]);
    expect(ensureFeatureIds(withIds)).toBe(withIds);
    expect(nextFeatureId(withIds)).toBe(3);
  });

  it('upserts and removes features by id', () => {
    const withIds = ensureFeatureIds(collection);
    const moved = upsertFeature(withIds, {
      type: 'Feature',
      id: 1,
      geometry: { type: 'Point', coordinates: [5, 5] },
      properties: {},
    });
    expect(moved.features[0]?.geometry).toEqual({ type: 'Point', coordinates: [5, 5] });
    expect(
      upsertFeature(withIds, { type: 'Feature', id: 9, geometry: null as never, properties: {} }).features,
    ).toHaveLength(3);
    expect(removeFeature(withIds, 2).features.map((feature) => feature.id)).toEqual([1]);
  });
});

describe('templates', () => {
  it('creates one template per unique value class', () => {
    const templates = esriTemplates(
      'polygon',
      {
        type: 'uniqueValue',
        field1: 'KIND',
        uniqueValueInfos: [
          { value: 1, label: 'Park', symbol: { color: [0, 128, 0, 255] } },
          { value: 2, label: 'Lake' },
        ],
      },
      'Areas',
    );
    expect(templates.map((template) => [template.label, template.attributes])).toEqual([
      ['Park', { KIND: 1 }],
      ['Lake', { KIND: 2 }],
    ]);
    expect(templates[0]?.swatch).toMatchObject({ type: 'fill', color: 'rgba(0, 128, 0, 1.00)' });
  });

  it('falls back to one template per geometry type', () => {
    expect(esriTemplates('point', { type: 'simple' }, 'Trees').map((template) => template.label)).toEqual([
      'Trees',
    ]);
    expect(modesOfFeatures([])).toEqual(['point', 'linestring', 'polygon']);
    expect(
      modesOfFeatures([
        { type: 'Feature', properties: {}, geometry: { type: 'MultiLineString', coordinates: [] } },
      ]),
    ).toEqual(['linestring']);
  });
});
