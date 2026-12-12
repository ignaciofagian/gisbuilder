import { describe, expect, it } from 'vitest';
import { InfoSummaryWidgetConfigSchema } from './info-summary.ts';
import { builtinWidgetConfigSchemas, isBuiltinWidgetType } from './index.ts';

describe('info summary widget config', () => {
  it('applies defaults', () => {
    expect(InfoSummaryWidgetConfigSchema.parse({ layers: [{ layerId: 'fires' }] })).toEqual({
      layers: [{ layerId: 'fires', fields: [] }],
      scope: 'extent',
      showCount: true,
      expanded: false,
      maxFeatures: 50,
      pointZoom: 16,
    });
  });

  it('accepts map image sub-layers, titles and fields', () => {
    const config = InfoSummaryWidgetConfigSchema.parse({
      layers: [
        {
          layerId: 'wildfires',
          sublayer: 0,
          title: 'Ongoing fires',
          featureTitle: '{FIRE_NAME} ({PER_CONT} %)',
          fields: ['AREA_'],
        },
      ],
      scope: 'all',
      refreshInterval: 60,
    });
    expect(config.layers[0]).toMatchObject({ sublayer: 0, fields: ['AREA_'] });
    expect(config.refreshInterval).toBe(60);
  });

  it('keeps field names that are not plain ASCII (they are never sent as SQL)', () => {
    const config = InfoSummaryWidgetConfigSchema.parse({ layers: [{ layerId: 'a', fields: ['Ubicación'] }] });
    expect(config.layers[0]?.fields).toEqual(['Ubicación']);
  });

  it('rejects empty layer lists and too frequent refreshes', () => {
    expect(InfoSummaryWidgetConfigSchema.safeParse({ layers: [] }).success).toBe(false);
    expect(
      InfoSummaryWidgetConfigSchema.safeParse({ layers: [{ layerId: 'a' }], refreshInterval: 1 }).success,
    ).toBe(false);
  });

  it('is a built-in widget', () => {
    expect(isBuiltinWidgetType('info-summary')).toBe(true);
    expect(builtinWidgetConfigSchemas['info-summary']).toBe(InfoSummaryWidgetConfigSchema);
  });
});
