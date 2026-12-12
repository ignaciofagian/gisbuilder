import { describe, expect, it } from 'vitest';
import { withUnderlays } from './basemap';

describe('withUnderlays', () => {
  it('puts rasters above the background and below the other style layers', () => {
    const style = withUnderlays(
      {
        version: 8,
        sources: {},
        layers: [
          { id: 'bg', type: 'background' },
          { id: 'water', type: 'fill', source: 'v', 'source-layer': 'water' },
        ],
      },
      [{ tiles: ['https://h/{z}/{y}/{x}'], tileSize: 256, opacity: 0.5 }],
    );
    expect(style.layers.map((layer) => layer.id)).toEqual(['bg', 'basemap-underlay-0', 'water']);
    expect(style.sources['basemap-underlay-0']).toMatchObject({
      type: 'raster',
      tiles: ['https://h/{z}/{y}/{x}'],
    });
    expect(style.layers[1]).toMatchObject({ paint: { 'raster-opacity': 0.5 } });
  });
});
