import type { Basemap, BasemapUnderlay } from '@ignaciofagian/gisbuilder-config';
import type { LayerSpecification, SpriteSpecification, StyleSpecification } from 'maplibre-gl';
import { isOperationalId } from './ids';
import { loadStyle } from './style-loader';

/** Builds the base style document for a basemap. */
export async function resolveBasemapStyle(
  basemap: Basemap,
  defaultGlyphs: string,
  signal?: AbortSignal,
): Promise<StyleSpecification> {
  const { source } = basemap;
  if (source.type === 'raster') {
    return {
      version: 8,
      glyphs: defaultGlyphs,
      sources: {
        basemap: {
          type: 'raster',
          tiles: source.tiles,
          tileSize: source.tileSize,
          ...(source.attribution ? { attribution: source.attribution } : {}),
          ...(source.maxZoom !== undefined ? { maxzoom: source.maxZoom } : {}),
        },
      },
      layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
    };
  }

  const style = await loadStyle(source.url, signal);
  return withUnderlays({ ...style, glyphs: style.glyphs ?? defaultGlyphs }, source.underlays);
}

/** Inserts raster underlays right above the style's leading background layers. */
export function withUnderlays(
  style: StyleSpecification,
  underlays: readonly BasemapUnderlay[],
): StyleSpecification {
  if (underlays.length === 0) return style;
  const sources: StyleSpecification['sources'] = { ...style.sources };
  const layers: LayerSpecification[] = underlays.map((underlay, index) => {
    const id = `basemap-underlay-${index}`;
    sources[id] = {
      type: 'raster',
      tiles: underlay.tiles,
      tileSize: underlay.tileSize,
      ...(underlay.attribution ? { attribution: underlay.attribution } : {}),
      ...(underlay.maxZoom !== undefined ? { maxzoom: underlay.maxZoom } : {}),
    };
    return {
      id,
      type: 'raster',
      source: id,
      ...(underlay.opacity < 1 ? { paint: { 'raster-opacity': underlay.opacity } } : {}),
    };
  });
  let insertAt = 0;
  while (style.layers[insertAt]?.type === 'background') insertAt += 1;
  return {
    ...style,
    sources,
    layers: [...style.layers.slice(0, insertAt), ...layers, ...style.layers.slice(insertAt)],
  };
}

type SpriteEntry = { id: string; url: string };

function toSpriteArray(sprite: SpriteSpecification | undefined): SpriteEntry[] {
  if (sprite === undefined) return [];
  return typeof sprite === 'string' ? [{ id: 'default', url: sprite }] : [...sprite];
}

/**
 * `transformStyle` callback for basemap switches: keeps every operational
 * source, layer and sprite of the previous style on top of the new basemap.
 */
export function carryOverOperationalContent(
  previous: StyleSpecification | undefined,
  next: StyleSpecification,
): StyleSpecification {
  if (!previous) return next;

  const operationalSources = Object.fromEntries(
    Object.entries(previous.sources).filter(([id]) => isOperationalId(id)),
  );
  const operationalLayers = previous.layers.filter((layer) => isOperationalId(layer.id));
  const operationalSprites = toSpriteArray(previous.sprite).filter((sprite) => isOperationalId(sprite.id));
  const sprites = [...toSpriteArray(next.sprite), ...operationalSprites];

  return {
    ...next,
    sources: { ...next.sources, ...operationalSources },
    layers: [...next.layers, ...operationalLayers],
    ...(sprites.length > 0 ? { sprite: sprites } : {}),
  };
}
