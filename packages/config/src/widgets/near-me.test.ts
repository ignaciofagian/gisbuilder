import { describe, expect, it } from 'vitest';
import { builtinWidgetConfigSchemas } from './index.ts';
import { NearMeWidgetConfigSchema } from './near-me.ts';

describe('NearMeWidgetConfigSchema', () => {
  it('is registered as the "near-me" built-in widget', () => {
    expect(builtinWidgetConfigSchemas['near-me']).toBe(NearMeWidgetConfigSchema);
  });

  it('fills in defaults', () => {
    const config = NearMeWidgetConfigSchema.parse({ layers: [{ layerId: 'schools' }] });
    expect(config).toMatchObject({
      unit: 'kilometers',
      defaultDistance: 1,
      maxDistance: 10,
      distanceInput: 'slider-and-number',
      proximitySearch: true,
      showBuffer: true,
      locate: true,
      mapClick: true,
      showCounts: true,
      showEmptyLayers: false,
      directions: false,
      showPopup: true,
      zoomToResults: true,
    });
    expect(config.sources).toEqual([expect.objectContaining({ type: 'nominatim' })]);
    expect(config.maxResults).toBeUndefined();
  });

  it('accepts map service sub-layers and geocoder sources', () => {
    const result = NearMeWidgetConfigSchema.safeParse({
      layers: [{ layerId: 'utilities', sublayer: 2, title: 'Hydrants', resultTitle: '{NAME}' }],
      unit: 'miles',
      defaultDistance: 5,
      maxDistance: 25,
      distanceInput: 'slider',
      maxResults: 10,
      sources: [{ type: 'arcgis-geocoder', countryCode: 'US' }],
      noResultsMessage: 'Nothing near you',
      directions: true,
    });
    expect(result.success).toBe(true);
  });

  it('rejects a configuration without layers', () => {
    expect(NearMeWidgetConfigSchema.safeParse({ layers: [] }).success).toBe(false);
  });

  it('rejects a default distance above the maximum', () => {
    const result = NearMeWidgetConfigSchema.safeParse({
      layers: [{ layerId: 'schools' }],
      defaultDistance: 20,
      maxDistance: 10,
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(['defaultDistance']);
  });

  it('rejects unknown units and inputs', () => {
    const layers = [{ layerId: 'schools' }];
    expect(NearMeWidgetConfigSchema.safeParse({ layers, unit: 'yards' }).success).toBe(false);
    expect(NearMeWidgetConfigSchema.safeParse({ layers, distanceInput: 'textbox' }).success).toBe(false);
  });
});
