import type { Feature, Geometry } from 'geojson';
import { describe, expect, it } from 'vitest';
import { sliderStep } from './DistanceInput';
import {
  circleBounds,
  circlePolygon,
  directionsUrl,
  formatDistance,
  fromMeters,
  haversineDistance,
  nearestPoint,
  toMeters,
} from './distance';
import { rankByDistance } from './nearby';

const MONTEVIDEO: [number, number] = [-56.1645, -34.9011];
/** Degrees of latitude in one kilometer (on the mean Earth radius). */
const KM_IN_LAT = 1 / 111.195;

function feature(id: number, geometry: Geometry): Feature {
  return { type: 'Feature', id, geometry, properties: { id } };
}

function pointNorth(km: number): [number, number] {
  return [MONTEVIDEO[0], MONTEVIDEO[1] + km * KM_IN_LAT];
}

describe('distance units', () => {
  it('converts to and from meters', () => {
    expect(toMeters(2, 'kilometers')).toBe(2000);
    expect(toMeters(1, 'miles')).toBeCloseTo(1609.344);
    expect(toMeters(10, 'feet')).toBeCloseTo(3.048);
    expect(fromMeters(1609.344, 'miles')).toBeCloseTo(1);
    expect(fromMeters(500, 'meters')).toBe(500);
  });

  it('formats distances in the chosen unit', () => {
    expect(formatDistance(1234.5, 'kilometers', 'en')).toBe('1.23 km');
    expect(formatDistance(1234.5, 'meters', 'en')).toBe('1,235 m');
    expect(formatDistance(1609.344 * 2.5, 'miles', 'en')).toBe('2.5 mi');
    expect(formatDistance(1234.5, 'kilometers', 'es')).toBe('1,23 km');
  });

  it('picks round slider steps', () => {
    expect(sliderStep(100)).toBe(1);
    expect(sliderStep(10)).toBeCloseTo(0.1);
    expect(sliderStep(25)).toBeCloseTo(0.5);
    expect(sliderStep(1000)).toBe(10);
  });
});

describe('geodesy', () => {
  it('measures great-circle distances', () => {
    expect(haversineDistance(MONTEVIDEO, pointNorth(10))).toBeCloseTo(10_000, -1);
    // Montevideo to Buenos Aires, about 205 km.
    expect(haversineDistance(MONTEVIDEO, [-58.3816, -34.6037]) / 1000).toBeCloseTo(205, -1);
  });

  it('builds a closed circle whose vertices are at the radius', () => {
    const circle = circlePolygon(MONTEVIDEO, 5000, 32);
    const ring = circle.coordinates[0]!;
    expect(ring).toHaveLength(33);
    expect(ring[0]).toEqual(ring[32]);
    for (const vertex of ring) expect(haversineDistance(MONTEVIDEO, vertex)).toBeCloseTo(5000, 0);
  });

  it('bounds the circle', () => {
    const [west, south, east, north] = circleBounds(MONTEVIDEO, 5000);
    for (const [lng, lat] of circlePolygon(MONTEVIDEO, 5000).coordinates[0]!) {
      expect(lng).toBeGreaterThanOrEqual(west - 1e-9);
      expect(lng).toBeLessThanOrEqual(east + 1e-9);
      expect(lat).toBeGreaterThanOrEqual(south - 1e-9);
      expect(lat).toBeLessThanOrEqual(north + 1e-9);
    }
  });

  it('measures to the closest part of lines and polygons', () => {
    const [lng, lat] = MONTEVIDEO;
    const twoKmNorth = pointNorth(2)[1];
    const line: Geometry = {
      type: 'LineString',
      coordinates: [
        [lng - 0.1, twoKmNorth],
        [lng + 0.1, twoKmNorth],
      ],
    };
    const nearLine = nearestPoint(MONTEVIDEO, line)!;
    expect(nearLine.distance).toBeCloseTo(2000, -1);
    expect(nearLine.position[0]).toBeCloseTo(lng, 6);

    const square = (half: number): Geometry => ({
      type: 'Polygon',
      coordinates: [
        [
          [lng - half, lat - half],
          [lng + half, lat - half],
          [lng + half, lat + half],
          [lng - half, lat + half],
          [lng - half, lat - half],
        ],
      ],
    });
    expect(nearestPoint(MONTEVIDEO, square(0.01))).toEqual({ distance: 0, position: MONTEVIDEO });

    const withHole: Geometry = {
      type: 'Polygon',
      coordinates: [
        (square(0.05) as { coordinates: number[][][] }).coordinates[0]!,
        (square(0.01) as { coordinates: number[][][] }).coordinates[0]!,
      ],
    };
    // Inside the hole: the distance to its nearest (east or west) edge, 0.01° of longitude.
    const holeEdge = 0.01 * 111_195 * Math.cos((lat * Math.PI) / 180);
    expect(nearestPoint(MONTEVIDEO, withHole)!.distance).toBeCloseTo(holeEdge, -1);
  });

  it('uses the nearest point of multipoints and ignores empty geometries', () => {
    const multi: Geometry = { type: 'MultiPoint', coordinates: [pointNorth(5), pointNorth(1)] };
    expect(nearestPoint(MONTEVIDEO, multi)!.distance).toBeCloseTo(1000, -1);
    expect(nearestPoint(MONTEVIDEO, { type: 'MultiPoint', coordinates: [] })).toBeNull();
  });

  it('links to OpenStreetMap directions', () => {
    expect(directionsUrl([-56.1645, -34.9011], [-56.2, -34.85])).toBe(
      'https://www.openstreetmap.org/directions?route=-34.901100,-56.164500;-34.850000,-56.200000',
    );
  });
});

describe('rankByDistance', () => {
  const features = [
    feature(1, { type: 'Point', coordinates: pointNorth(3) }),
    feature(2, { type: 'Point', coordinates: pointNorth(0.5) }),
    feature(3, { type: 'Point', coordinates: pointNorth(12) }),
    feature(4, { type: 'Point', coordinates: pointNorth(1.5) }),
    { type: 'Feature', geometry: null, properties: {} } as unknown as Feature,
  ];

  it('keeps the features within the radius, nearest first', () => {
    const { ranked, total } = rankByDistance(features, MONTEVIDEO, 5000);
    expect(ranked.map((entry) => entry.feature.id)).toEqual([2, 4, 1]);
    expect(total).toBe(3);
    expect(ranked[0]!.distance).toBeCloseTo(500, -1);
  });

  it('limits the results but counts every feature within the radius', () => {
    const { ranked, total } = rankByDistance(features, MONTEVIDEO, 5000, 2);
    expect(ranked.map((entry) => entry.feature.id)).toEqual([2, 4]);
    expect(total).toBe(3);
  });

  it('finds features at the location with a zero distance', () => {
    const atLocation = [feature(9, { type: 'Point', coordinates: MONTEVIDEO })];
    expect(rankByDistance(atLocation, MONTEVIDEO, 0).ranked).toHaveLength(1);
  });
});
