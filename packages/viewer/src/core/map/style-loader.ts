import { httpFetch } from '@/core/auth/network';
import type { SourceSpecification, StyleSpecification } from 'maplibre-gl';
import { arcgisRequest } from '@/lib/arcgis-rest';
import { resolveTemplateUrl, trimTrailingSlash } from '@/lib/url';

const styleCache = new Map<string, Promise<StyleSpecification>>();

/**
 * Loads a MapLibre style (or an ArcGIS vector tile style) and makes it usable
 * by MapLibre: relative URLs become absolute and ArcGIS VectorTileServer
 * sources are converted into plain tile templates.
 */
export function loadStyle(url: string, signal?: AbortSignal): Promise<StyleSpecification> {
  const absoluteUrl = new URL(url, window.location.href).href;
  let pending = styleCache.get(absoluteUrl);
  if (!pending) {
    pending = fetchStyle(absoluteUrl, signal);
    pending.catch(() => styleCache.delete(absoluteUrl));
    styleCache.set(absoluteUrl, pending);
  }
  // Each caller gets its own copy because callers mutate the style.
  return pending.then((style) => structuredClone(style));
}

async function fetchStyle(styleUrl: string, signal?: AbortSignal): Promise<StyleSpecification> {
  const response = await httpFetch(styleUrl, { signal });
  if (!response.ok) throw new Error(`Could not load style ${styleUrl} (HTTP ${response.status})`);
  const style = (await response.json()) as StyleSpecification;
  return normalizeStyle(style, styleUrl, signal);
}

export async function normalizeStyle(
  style: StyleSpecification,
  styleUrl: string,
  signal?: AbortSignal,
): Promise<StyleSpecification> {
  const normalized = structuredClone(style);

  if (typeof normalized.sprite === 'string') {
    normalized.sprite = resolveTemplateUrl(normalized.sprite, styleUrl);
  } else if (Array.isArray(normalized.sprite)) {
    normalized.sprite = normalized.sprite.map((sprite) => ({
      ...sprite,
      url: resolveTemplateUrl(sprite.url, styleUrl),
    }));
  }
  if (normalized.glyphs) normalized.glyphs = resolveTemplateUrl(normalized.glyphs, styleUrl);

  const entries = await Promise.all(
    Object.entries(normalized.sources).map(
      async ([id, source]) => [id, await normalizeSource(source, styleUrl, signal)] as const,
    ),
  );
  normalized.sources = Object.fromEntries(entries);
  return normalized;
}

async function normalizeSource(
  source: SourceSpecification,
  styleUrl: string,
  signal?: AbortSignal,
): Promise<SourceSpecification> {
  const copy = { ...source } as SourceSpecification & { url?: string; tiles?: string[] };
  if (copy.tiles) copy.tiles = copy.tiles.map((tile) => resolveTemplateUrl(tile, styleUrl));
  if (copy.url) {
    copy.url = resolveTemplateUrl(copy.url, styleUrl);
    if (copy.type === 'vector' && /\/VectorTileServer\/?$/i.test(copy.url)) {
      return arcgisVectorTileSource(copy.url, copy, signal);
    }
  }
  return copy;
}

interface VectorTileServerInfo {
  tiles?: string[];
  maxzoom?: number;
  maxLOD?: number;
  tileInfo?: { lods?: unknown[] };
}

/** ArcGIS VectorTileServer endpoints are not TileJSON; expose them as tile templates. */
async function arcgisVectorTileSource(
  serviceUrl: string,
  source: SourceSpecification & { url?: string },
  signal?: AbortSignal,
): Promise<SourceSpecification> {
  const base = trimTrailingSlash(serviceUrl);
  let info: VectorTileServerInfo = {};
  try {
    info = await arcgisRequest<VectorTileServerInfo>(base, {}, signal);
  } catch {
    // Fall back to the standard tile template when the service description is unavailable.
  }
  const tiles = (info.tiles ?? ['tile/{z}/{y}/{x}.pbf']).map((tile) => resolveTemplateUrl(tile, `${base}/`));
  const lodCount = info.tileInfo?.lods?.length;
  const maxzoom = info.maxzoom ?? info.maxLOD ?? (lodCount ? lodCount - 1 : undefined);
  const { url: _url, ...rest } = source;
  return {
    ...rest,
    type: 'vector',
    tiles,
    ...(maxzoom !== undefined ? { maxzoom } : {}),
  } as SourceSpecification;
}
