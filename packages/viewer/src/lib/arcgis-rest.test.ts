import { describe, expect, it } from 'vitest';
import { envelopeParams } from './arcgis-rest';

describe('envelopeParams', () => {
  it('limits the query to the box', () => {
    expect(envelopeParams([-130, 20, -60, 55])).toEqual({
      geometry: '-130,20,-60,55',
      geometryType: 'esriGeometryEnvelope',
      inSR: 4326,
      spatialRel: 'esriSpatialRelIntersects',
    });
  });

  it('keeps a box exactly half the world wide', () => {
    expect(envelopeParams([-90, -60, 90, 60])).toHaveProperty('geometry', '-90,-60,90,60');
  });

  it('drops boxes wider than 180 degrees, which some servers invert', () => {
    expect(envelopeParams([-170, -60, 170, 60])).toEqual({});
    expect(envelopeParams([-180, -85, 180, 85])).toEqual({});
  });

  it('sends a box crossing the antimeridian as one ring per side', () => {
    const params = envelopeParams([170, 48, -140, 64]);
    expect(params).toMatchObject({ geometryType: 'esriGeometryPolygon', inSR: 4326 });
    const { rings } = JSON.parse(String(params.geometry)) as { rings: number[][][] };
    expect(rings.map((ring) => [ring[0], ring[2]])).toEqual([
      [
        [170, 48],
        [180, 64],
      ],
      [
        [-180, 48],
        [-140, 64],
      ],
    ]);
    expect(envelopeParams([20, -60, -20, 60])).toEqual({});
  });

  it('adds nothing without a box', () => {
    expect(envelopeParams(undefined)).toEqual({});
    expect(envelopeParams(null)).toEqual({});
  });
});
