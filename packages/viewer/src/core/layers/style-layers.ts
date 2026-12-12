import type { StyleLayer } from '@ignaciofagian/gisbuilder-config';
import type { LayerSpecification, Map as MapLibreMap, SourceSpecification } from 'maplibre-gl';
import type { LayerAdapterContext } from './types';
import type { LayerSourceType } from '@ignaciofagian/gisbuilder-config';

/** Paint properties that control the opacity of each MapLibre layer type. */
export const OPACITY_PROPERTIES: Record<string, readonly string[]> = {
  fill: ['fill-opacity'],
  line: ['line-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  symbol: ['icon-opacity', 'text-opacity'],
  raster: ['raster-opacity'],
  'fill-extrusion': ['fill-extrusion-opacity'],
  heatmap: ['heatmap-opacity'],
  hillshade: [],
  background: ['background-opacity'],
};

function zoomRange(
  ownMin: number | undefined,
  ownMax: number | undefined,
  layerMin: number | undefined,
  layerMax: number | undefined,
): { minzoom?: number; maxzoom?: number } {
  const minzoom = Math.max(ownMin ?? 0, layerMin ?? 0);
  const maxzoom = Math.min(ownMax ?? 24, layerMax ?? 24);
  return {
    ...(minzoom > 0 ? { minzoom } : {}),
    ...(maxzoom < 24 ? { maxzoom } : {}),
  };
}

/**
 * Whether a style layer only draws text labels (no icons, not along lines),
 * which can be drawn from one point per feature: see `labelPoints`.
 */
export function isPointLabelLayer(styleLayer: StyleLayer): boolean {
  const layout = styleLayer.layout ?? {};
  return (
    styleLayer.type === 'symbol' &&
    layout['text-field'] !== undefined &&
    layout['icon-image'] === undefined &&
    (layout['symbol-placement'] ?? 'point') === 'point'
  );
}

/**
 * Adds the config layer's style layers on top of `sourceId` (or the source
 * `sourceFor` picks), applying the layer visibility, zoom range and default
 * font. Returns the created ids.
 */
export function addStyleLayers<T extends LayerSourceType>(
  context: LayerAdapterContext<T>,
  styleLayers: readonly StyleLayer[],
  sourceFor: (styleLayer: StyleLayer) => string = () => context.sourceId,
): string[] {
  const { map, layer, styleLayerIdPrefix, defaultFont } = context;
  return styleLayers.map((styleLayer) => {
    const id = `${styleLayerIdPrefix}${styleLayer.id}`;
    const layout: Record<string, unknown> = {
      ...styleLayer.layout,
      visibility: layer.visible ? 'visible' : 'none',
    };
    if (
      styleLayer.type === 'symbol' &&
      layout['text-field'] !== undefined &&
      layout['text-font'] === undefined
    ) {
      layout['text-font'] = [...defaultFont];
    }
    const specification = {
      ...styleLayer,
      id,
      source: sourceFor(styleLayer),
      layout,
      ...zoomRange(styleLayer.minzoom, styleLayer.maxzoom, layer.minZoom, layer.maxZoom),
    } as unknown as LayerSpecification;
    map.addLayer(specification, context.getBeforeId());
    return id;
  });
}

/** Adds a raster source plus a single raster layer, as used by every image-based adapter. */
export function addRasterLayer<T extends LayerSourceType>(
  context: LayerAdapterContext<T>,
  source: SourceSpecification,
): string[] {
  const { map, layer, sourceId, styleLayerIdPrefix } = context;
  const attribution = layer.attribution;
  map.addSource(sourceId, attribution ? ({ ...source, attribution } as SourceSpecification) : source);
  const id = `${styleLayerIdPrefix}raster`;
  map.addLayer(
    {
      id,
      type: 'raster',
      source: sourceId,
      layout: { visibility: layer.visible ? 'visible' : 'none' },
      ...zoomRange(undefined, undefined, layer.minZoom, layer.maxZoom),
    },
    context.getBeforeId(),
  );
  return [id];
}

export function setStyleLayerVisibility(
  map: MapLibreMap,
  styleLayerIds: readonly string[],
  visible: boolean,
): void {
  for (const id of styleLayerIds) {
    if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', visible ? 'visible' : 'none');
  }
}
