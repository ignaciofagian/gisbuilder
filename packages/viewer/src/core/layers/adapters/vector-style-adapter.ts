import type { LayerSpecification } from 'maplibre-gl';
import { loadStyle } from '@/core/map/style-loader';
import type { LayerAdapter } from '../types';

const IMAGE_PROPERTIES = ['icon-image', 'fill-pattern', 'line-pattern', 'fill-extrusion-pattern'] as const;

/**
 * Adds every source and layer of an external style (e.g. an ArcGIS vector
 * tile layer) as one operational layer. Ids are namespaced, and sprite icon
 * references are rewritten to the namespaced sprite.
 */
export const vectorStyleAdapter: LayerAdapter<'vector-style'> = {
  type: 'vector-style',
  async add(context) {
    const { map, layer, sourceId, styleLayerIdPrefix, signal } = context;
    const style = await loadStyle(layer.source.styleUrl, signal);

    const sourceIds = new Map<string, string>();
    for (const [id, source] of Object.entries(style.sources)) {
      const namespacedId = `${sourceId}__${id}`;
      sourceIds.set(id, namespacedId);
      map.addSource(namespacedId, source);
    }

    const spriteId = typeof style.sprite === 'string' ? sourceId : undefined;
    if (spriteId && typeof style.sprite === 'string') map.addSprite(spriteId, style.sprite);
    if (Array.isArray(style.sprite)) {
      console.warn(`[${layer.id}] Multi-sprite styles are not supported; icons may be missing.`);
    }

    const styleLayerIds: string[] = [];
    for (const styleLayer of style.layers) {
      if (styleLayer.type === 'background' || !('source' in styleLayer)) continue;
      const namespacedSource = sourceIds.get(styleLayer.source);
      if (!namespacedSource) continue;

      const id = `${styleLayerIdPrefix}${styleLayer.id}`;
      const layout = { ...styleLayer.layout, visibility: layer.visible ? 'visible' : 'none' } as Record<
        string,
        unknown
      >;
      const paint = { ...styleLayer.paint } as Record<string, unknown>;
      if (spriteId) {
        for (const property of IMAGE_PROPERTIES) {
          if (typeof layout[property] === 'string') layout[property] = `${spriteId}:${layout[property]}`;
          if (typeof paint[property] === 'string') paint[property] = `${spriteId}:${paint[property]}`;
        }
      }
      map.addLayer(
        {
          ...styleLayer,
          id,
          source: namespacedSource,
          layout,
          paint,
          ...(layer.minZoom !== undefined
            ? { minzoom: Math.max(layer.minZoom, styleLayer.minzoom ?? 0) }
            : {}),
          ...(layer.maxZoom !== undefined
            ? { maxzoom: Math.min(layer.maxZoom, styleLayer.maxzoom ?? 24) }
            : {}),
        } as LayerSpecification,
        context.getBeforeId(),
      );
      styleLayerIds.push(id);
    }

    return { styleLayerIds };
  },
};
