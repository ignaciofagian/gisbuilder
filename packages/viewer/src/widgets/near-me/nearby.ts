import type { Layer, LngLat, NearMeLayer, Popup } from '@ignaciofagian/gisbuilder-config';
import type { Feature, Position } from 'geojson';
import type { IdentifiedFeature } from '@/core/layers/types';
import { queryLayerFeatures, toDisplayFields } from '@/lib/layer-features';
import { toResultItems } from '../query/result-items';
import { circleBounds, nearestPoint } from './distance';

/*
 * Finds the features of the configured layers within a distance of a
 * location. The circle's bounding box narrows the query (on the server for
 * ArcGIS layers); exact distances are then measured here.
 */

/** Features fetched per layer before measuring; the nearest `maxResults` are kept. */
const MAX_CANDIDATES = 2000;

/** Slack, in meters, for features exactly at the location (e.g. a geocoded point on a point feature). */
const TOLERANCE = 0.5;

export interface RankedFeature {
  feature: Feature;
  /** Meters from the location to the closest part of the feature. */
  distance: number;
  /** Closest position of the feature, for directions and its popup. */
  position: Position;
}

/**
 * The features within `radius` meters of `location`, nearest first, and at
 * most `limit` of them. `total` counts every feature within the radius.
 */
export function rankByDistance(
  features: readonly Feature[],
  location: LngLat,
  radius: number,
  limit?: number,
): { ranked: RankedFeature[]; total: number } {
  const within: RankedFeature[] = [];
  for (const feature of features) {
    if (!feature.geometry) continue;
    const nearest = nearestPoint(location, feature.geometry);
    if (nearest && nearest.distance <= radius + TOLERANCE) within.push({ feature, ...nearest });
  }
  within.sort((a, b) => a.distance - b.distance);
  return { ranked: limit === undefined ? within : within.slice(0, limit), total: within.length };
}

export interface NearbyResult extends RankedFeature {
  key: string;
  title: string;
  /** What the app's popup shows for this feature. */
  identified: IdentifiedFeature;
}

export interface LayerResults {
  key: string;
  title: string;
  results: NearbyResult[];
  /** Features within the distance, including those left out by the result limit. */
  total: number;
  /** Some candidates were not fetched (too many features in the area). */
  truncated: boolean;
  error?: string;
}

export interface NearbySearch {
  location: LngLat;
  /** Search distance in meters. */
  radius: number;
  maxResults?: number;
  locale: string;
  untitled: (position: number) => string;
  signal: AbortSignal;
}

function popupOf(layer: Layer, sublayer: number | undefined): Popup | undefined {
  if (sublayer !== undefined && layer.source.type === 'arcgis-map-image')
    return layer.source.sublayerPopups?.[String(sublayer)];
  return layer.popup;
}

/** Features of one configured layer near the location. Throws when the layer cannot be queried. */
export async function searchLayer(
  layer: Layer,
  target: NearMeLayer,
  search: NearbySearch,
): Promise<Omit<LayerResults, 'key' | 'title'>> {
  const query = await queryLayerFeatures(
    { layer, ...(target.sublayer !== undefined ? { sublayer: target.sublayer } : {}) },
    {
      where: '1=1',
      outFields: ['*'],
      maxFeatures: MAX_CANDIDATES,
      spatial: { type: 'extent', bbox: circleBounds(search.location, search.radius) },
    },
    search.signal,
  );
  const { ranked, total } = rankByDistance(query.features, search.location, search.radius, search.maxResults);
  const popup = popupOf(layer, target.sublayer);
  const items = toResultItems(
    ranked.map((entry) => entry.feature),
    {
      titleTemplate: target.resultTitle ?? popup?.title,
      detailFields: [],
      fields: toDisplayFields(query.fields),
      locale: search.locale,
      untitled: search.untitled,
    },
  );
  const results = ranked.map((entry, index) => ({
    ...entry,
    key: items[index]?.key ?? String(index),
    title: items[index]?.title ?? search.untitled(index + 1),
    identified: {
      layerId: layer.id,
      properties: entry.feature.properties ?? {},
      ...(target.title ? { sourceTitle: target.title } : {}),
      ...(popup ? { popup } : {}),
    },
  }));
  return { results, total, truncated: query.truncated };
}
