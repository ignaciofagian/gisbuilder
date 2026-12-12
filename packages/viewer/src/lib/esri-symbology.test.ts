import { describe, expect, it } from 'vitest';
import { parseServiceLegend } from './arcgis-legend';
import { fallbackStyle, rendererToStyle } from './esri-renderer-style';
import {
  esriColorToCss,
  esriDashArray,
  pictureUrl,
  rendererLegendItems,
  symbolSwatchSvg,
  type EsriRenderer,
  type EsriSymbol,
} from './esri-symbols';

const RED = [255, 0, 0, 255];
const fill = (color: number[]): EsriSymbol => ({
  type: 'esriSFS',
  style: 'esriSFSSolid',
  color,
  outline: { type: 'esriSLS', style: 'esriSLSSolid', color: [0, 0, 0, 255], width: 0.75 },
});

describe('esri symbols', () => {
  it('converts colors and dash styles', () => {
    expect(esriColorToCss([255, 0, 0, 128])).toBe('rgba(255, 0, 0, 0.502)');
    expect(esriColorToCss(null)).toBeNull();
    expect(esriDashArray('esriSLSDash')).toEqual([4, 3]);
    expect(esriDashArray('esriSLSSolid')).toBeUndefined();
  });

  it('resolves picture URLs from embedded data or the layer images resource', () => {
    expect(pictureUrl({ type: 'esriPMS', imageData: 'AAA', contentType: 'image/png' })).toBe(
      'data:image/png;base64,AAA',
    );
    expect(pictureUrl({ type: 'esriPMS', url: 'abc123' }, 'https://h/MapServer/2/')).toBe(
      'https://h/MapServer/2/images/abc123',
    );
  });

  it('draws marker shapes, lines and hatched fills as SVG swatches', () => {
    expect(symbolSwatchSvg({ type: 'esriSMS', style: 'esriSMSDiamond', color: RED, size: 8 })).toContain(
      '<polygon',
    );
    expect(symbolSwatchSvg({ type: 'esriSLS', style: 'esriSLSDash', color: RED, width: 2 })).toContain(
      'stroke-dasharray',
    );
    expect(symbolSwatchSvg({ ...fill(RED), style: 'esriSFSForwardDiagonal' })).toContain('<pattern');
    expect(symbolSwatchSvg({ type: 'esriTS' })).toBeNull();
  });

  it('lists one legend item per value plus the default symbol', () => {
    const renderer: EsriRenderer = {
      type: 'uniqueValue',
      field1: 'KIND',
      uniqueValueInfos: [
        { value: 'A', label: 'Kind A', symbol: fill(RED) },
        { value: 'B', label: 'Kind B', symbol: fill([0, 0, 255, 255]) },
      ],
      defaultSymbol: fill([128, 128, 128, 255]),
      defaultLabel: 'Other',
    };
    const items = rendererLegendItems(renderer);
    expect(items.map((item) => item.label)).toEqual(['Kind A', 'Kind B', 'Other']);
    expect(items[0]?.symbol).toMatchObject({ type: 'image' });
  });
});

describe('rendererToStyle', () => {
  const options = { imagePrefix: 'layer:' };

  it('draws a simple fill with its outline and the layer transparency', () => {
    const { style, images } = rendererToStyle(
      { renderer: { type: 'simple', symbol: fill(RED) }, transparency: 25 },
      'esriGeometryPolygon',
      options,
    );
    expect(images).toEqual([]);
    expect(style.map((layer) => layer.type)).toEqual(['fill', 'line']);
    expect(style[0]?.paint).toMatchObject({ 'fill-color': 'rgba(255, 0, 0, 1)', 'fill-opacity': 0.75 });
    expect(style[1]?.paint).toMatchObject({ 'line-width': 1 });
  });

  it('filters unique values by the joined fields and draws the default symbol below', () => {
    const { style } = rendererToStyle(
      {
        renderer: {
          type: 'uniqueValue',
          field1: 'A',
          field2: 'B',
          fieldDelimiter: '|',
          uniqueValueInfos: [{ value: '1|<Null>', symbol: { type: 'esriSLS', color: RED, width: 1 } }],
          defaultSymbol: { type: 'esriSLS', color: [0, 0, 0, 255], width: 1 },
        },
      },
      'esriGeometryPolyline',
      options,
    );
    const key = ['concat', ['to-string', ['get', 'A']], '|', ['to-string', ['get', 'B']]];
    expect(style[0]?.filter).toEqual(['!', ['in', key, ['literal', ['1|']]]]);
    expect(style[1]?.filter).toEqual(['==', key, '1|']);
  });

  it('builds class break ranges from the minimum value', () => {
    const symbol: EsriSymbol = { type: 'esriSMS', style: 'esriSMSCircle', color: RED, size: 6 };
    const { style } = rendererToStyle(
      {
        renderer: {
          type: 'classBreaks',
          field: 'POP',
          minValue: 0,
          classBreakInfos: [
            { classMaxValue: 10, symbol },
            { classMaxValue: 100, symbol },
          ],
        },
      },
      'esriGeometryPoint',
      options,
    );
    const value = ['to-number', ['get', 'POP']];
    const hasValue = ['!=', ['get', 'POP'], null];
    expect(style[0]).toMatchObject({ type: 'circle', paint: { 'circle-radius': 4 } });
    expect(style[0]?.filter).toEqual(['all', hasValue, ['<=', value, 10], ['>=', value, 0]]);
    expect(style[1]?.filter).toEqual(['all', hasValue, ['<=', value, 100], ['>', value, 10]]);
  });

  it('turns marker shapes, pictures and hatches into icons and patterns', () => {
    const { style, images } = rendererToStyle(
      {
        renderer: {
          type: 'uniqueValue',
          field1: 'T',
          uniqueValueInfos: [
            { value: 'square', symbol: { type: 'esriSMS', style: 'esriSMSSquare', color: RED, size: 6 } },
            { value: 'pin', symbol: { type: 'esriPMS', imageData: 'AAA', width: 12, height: 12, angle: 45 } },
          ],
        },
      },
      'esriGeometryPoint',
      options,
    );
    expect(images.map((image) => image.id)).toEqual(['layer:0', 'layer:1']);
    expect(images[0]).toMatchObject({ pixelRatio: 2 });
    expect(images[1]).toMatchObject({ url: 'data:image/png;base64,AAA', width: 16 });
    expect(style[1]?.layout).toMatchObject({ 'icon-image': 'layer:1', 'icon-rotate': -45 });

    const hatched = rendererToStyle(
      { renderer: { type: 'simple', symbol: { ...fill(RED), style: 'esriSFSCross' } } },
      'esriGeometryPolygon',
      options,
    );
    expect(hatched.style[0]?.paint).toMatchObject({ 'fill-pattern': 'layer:0' });
  });

  it('falls back to a plain style per geometry', () => {
    expect(rendererToStyle(undefined, 'esriGeometryPolyline', options).style).toEqual(fallbackStyle('line'));
    expect(
      rendererToStyle({ renderer: { type: 'heatmap' } }, 'esriGeometryPoint', options).style[0]?.type,
    ).toBe('circle');
  });
});

describe('parseServiceLegend', () => {
  it('reads the legend of every sub-layer', () => {
    const legend = parseServiceLegend(
      {
        layers: [
          {
            layerId: 3,
            legend: [{ label: 'Roads', imageData: 'AAA', contentType: 'image/png', width: 20, height: 20 }],
          },
          { layerId: 4, legend: [{ label: '', url: 'abc' }] },
        ],
      },
      'https://h/MapServer',
    );
    expect(legend.get(3)).toEqual([
      { label: 'Roads', symbol: { type: 'image', url: 'data:image/png;base64,AAA', width: 20, height: 20 } },
    ]);
    expect(legend.get(4)?.[0]?.symbol).toEqual({ type: 'image', url: 'https://h/MapServer/4/images/abc' });
  });
});
