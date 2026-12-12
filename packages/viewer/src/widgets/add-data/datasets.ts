import { httpFetch } from '@/core/auth/network';
import { LayerSchema, type Layer } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import type { Translate } from '@/core/i18n';
import { getFeatureLayerInfo, queryExtent } from '@/lib/arcgis-rest';
import { boundsOf, type BoundingBox } from '@/lib/geometry';
import { uniqueLayerId } from '@/lib/ids';
import { titleFromUrl } from './formats';
import { toFeatureCollection } from '@/lib/geojson';
import { buildVectorLayer, geometryKinds, kindOfEsriGeometry, type KindLabels } from './layer-style';

/** Prefix of the ids of layers created by this widget. */
const ID_PREFIX = 'added';

export interface LayerFactoryContext {
  existingIds: readonly string[];
  /** Index in the data palette, so every added layer gets its own color. */
  colorIndex: number;
  color: string;
  /** Translations of the widget, for user-facing errors and legend labels. */
  t: Translate;
}

function kindLabels(t: Translate): KindLabels {
  return { point: t('legend.points'), line: t('legend.lines'), polygon: t('legend.areas') };
}

function layerIdFor(title: string, existingIds: readonly string[]): string {
  return uniqueLayerId(`${ID_PREFIX}-${title.toLowerCase()}`, existingIds);
}

/** Builds an inline GeoJSON layer for parsed data. */
export function createGeoJsonLayer(
  title: string,
  collection: FeatureCollection,
  context: LayerFactoryContext,
): Layer {
  const kinds = geometryKinds(collection);
  if (kinds.length === 0) throw new Error(context.t('errors.noGeometry', { title }));
  return LayerSchema.parse(
    buildVectorLayer({
      id: layerIdFor(title, context.existingIds),
      title,
      source: { type: 'geojson', data: collection as unknown as Record<string, unknown> },
      kinds,
      color: context.color,
      kindLabels: kindLabels(context.t),
    }),
  );
}

/** Downloads a GeoJSON document. */
export async function fetchGeoJson(
  url: string,
  t: Translate,
  signal?: AbortSignal,
): Promise<FeatureCollection> {
  const response = await httpFetch(url, { signal });
  if (!response.ok) throw new Error(t('errors.httpStatus', { status: response.status }));
  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new Error(t('errors.notJson'));
  }
  return toFeatureCollection(body);
}

export interface ArcGisLayerOptions {
  maxFeatures: number;
}

/** Builds an `arcgis-feature` layer after checking the service describes a vector layer. */
export async function createArcGisLayer(
  url: string,
  options: ArcGisLayerOptions,
  context: LayerFactoryContext,
  signal?: AbortSignal,
): Promise<Layer> {
  const info = await getFeatureLayerInfo(url, signal);
  const kind = kindOfEsriGeometry(info.geometryType);
  if (!kind) {
    throw new Error(
      info.type === 'Table' ? context.t('errors.tableWithoutGeometry') : context.t('errors.notFeatureLayer'),
    );
  }
  const title = info.name || titleFromUrl(url);
  return LayerSchema.parse(
    buildVectorLayer({
      id: layerIdFor(title, context.existingIds),
      title,
      source: { type: 'arcgis-feature', url, maxFeatures: options.maxFeatures },
      kinds: [kind],
      color: context.color,
      kindLabels: kindLabels(context.t),
      ...(info.copyrightText ? { attribution: info.copyrightText } : {}),
    }),
  );
}

/** Extent of a vector layer's data, when it can be determined. */
export async function layerBounds(layer: Layer, signal?: AbortSignal): Promise<BoundingBox | null> {
  const { source } = layer;
  if (source.type === 'geojson' && typeof source.data === 'object') {
    return boundsOf(toFeatureCollection(source.data));
  }
  if (source.type === 'arcgis-feature') return queryExtent(source.url, source.where, signal);
  return null;
}

/** Number of features of an inline GeoJSON layer (`undefined` for remote data). */
export function inlineFeatureCount(layer: Layer): number | undefined {
  const { source } = layer;
  if (source.type !== 'geojson' || typeof source.data !== 'object') return undefined;
  const features = (source.data as { features?: unknown }).features;
  return Array.isArray(features) ? features.length : undefined;
}
