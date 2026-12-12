import { LayerSchema } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import { describe, expect, it } from 'vitest';
import { detectCoordinateColumns, parseCoordinate, rowsToPoints } from './csv';
import { acceptAttribute, baseName, detectFileFormat, isArcGisLayerUrl, titleFromUrl } from './formats';
import {
  buildVectorLayer,
  DATA_PALETTE,
  defaultStyleLayers,
  geometryKinds,
  kindOfEsriGeometry,
  paletteColor,
} from './layer-style';

describe('detectCoordinateColumns', () => {
  it.each([
    [['Name', 'Latitude', 'Longitude'], { latitude: 'Latitude', longitude: 'Longitude' }],
    [['lat', 'lng', 'value'], { latitude: 'lat', longitude: 'lng' }],
    [['POINT_Y', 'POINT_X'], { latitude: 'POINT_Y', longitude: 'POINT_X' }],
    [['y', 'x'], { latitude: 'y', longitude: 'x' }],
    [
      ['Decimal Latitude', 'decimal_longitude'],
      { latitude: 'Decimal Latitude', longitude: 'decimal_longitude' },
    ],
  ])('finds the coordinate columns of %j', (headers, expected) => {
    expect(detectCoordinateColumns(headers)).toEqual(expected);
  });

  it('prefers explicit names over x/y', () => {
    expect(detectCoordinateColumns(['x', 'y', 'lat', 'lon'])).toEqual({ latitude: 'lat', longitude: 'lon' });
  });

  it('returns null without coordinates', () => {
    expect(detectCoordinateColumns(['name', 'address'])).toBeNull();
  });
});

describe('rowsToPoints', () => {
  it('builds points and skips invalid rows', () => {
    const { collection, skipped } = rowsToPoints(
      [
        { name: 'A', lat: -34.9, lon: -56.16 },
        { name: 'B', lat: '40,5', lon: '-3.7' },
        { name: 'C', lat: 'n/a', lon: 1 },
        { name: 'D', lat: 95, lon: 1 },
      ],
      { latitude: 'lat', longitude: 'lon' },
    );
    expect(collection.features.map((feature) => feature.geometry.coordinates)).toEqual([
      [-56.16, -34.9],
      [-3.7, 40.5],
    ]);
    expect(collection.features[0]?.properties).toMatchObject({ name: 'A' });
    expect(skipped).toBe(2);
  });

  it('parses coordinates with either decimal separator', () => {
    expect(parseCoordinate(' 12,5 ')).toBe(12.5);
    expect(parseCoordinate('abc')).toBeNull();
    expect(parseCoordinate(null)).toBeNull();
  });
});

describe('formats', () => {
  it('detects formats from file names among the allowed ones', () => {
    expect(detectFileFormat('Parcels.ZIP', ['shapefile', 'csv'])).toBe('shapefile');
    expect(detectFileFormat('trip.gpx', ['geojson'])).toBeNull();
    expect(acceptAttribute(['geojson', 'kml'])).toBe('.geojson,.json,.kml');
  });

  it('recognises ArcGIS layer URLs', () => {
    expect(isArcGisLayerUrl('https://host/arcgis/rest/services/A/FeatureServer/0')).toBe(true);
    expect(isArcGisLayerUrl('https://host/arcgis/rest/services/A/MapServer/12/')).toBe(true);
    expect(isArcGisLayerUrl('https://host/data/points.geojson')).toBe(false);
  });

  it('derives titles', () => {
    expect(baseName('C:\\data\\my.file.geojson')).toBe('my.file');
    expect(titleFromUrl('https://host/data/My%20Points.geojson?x=1')).toBe('My Points');
  });
});

const mixed: FeatureCollection = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: [[0, 0]] } },
    {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'GeometryCollection',
        geometries: [
          {
            type: 'Polygon',
            coordinates: [
              [
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 0],
              ],
            ],
          },
        ],
      },
    },
    { type: 'Feature', properties: {}, geometry: null as never },
  ],
};

describe('default styling', () => {
  it('detects geometry kinds in drawing order', () => {
    expect(geometryKinds(mixed)).toEqual(['polygon', 'point']);
    expect(kindOfEsriGeometry('esriGeometryPolyline')).toBe('line');
    expect(kindOfEsriGeometry('esriGeometryMultiPatch')).toBeNull();
  });

  it('creates one style per kind, filtered by geometry type', () => {
    const styles = defaultStyleLayers(['polygon', 'point'], '#123456');
    expect(styles.map((style) => style.id)).toEqual(['fill', 'outline', 'point']);
    expect(styles.every((style) => style.filter !== undefined)).toBe(true);
  });

  it('cycles through the palette', () => {
    expect(paletteColor(0)).toBe(DATA_PALETTE[0]);
    expect(paletteColor(DATA_PALETTE.length + 1)).toBe(DATA_PALETTE[1]);
  });

  it('builds a valid layer config with legend and popup', () => {
    const layer = LayerSchema.parse(
      buildVectorLayer({
        id: 'added-test',
        title: 'Test',
        source: { type: 'geojson', data: mixed as unknown as Record<string, unknown> },
        kinds: ['point'],
        color: '#123456',
        kindLabels: { point: 'Points', line: 'Lines', polygon: 'Areas' },
      }),
    );
    expect(layer.legend?.items).toEqual([
      { label: 'Test', symbol: expect.objectContaining({ type: 'circle', color: '#123456' }) },
    ]);
    expect(layer.popup).toEqual({ fields: [] });
  });
});
