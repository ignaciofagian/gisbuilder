import type { Bounds, LngLat } from '@ignaciofagian/gisbuilder-config';
import type { IdentifiedFeature } from '@/core/layers/types';

export interface SearchResult {
  id: string;
  label: string;
  center: LngLat;
  bounds?: Bounds;
  /** Zoom for a point result, when its source sets one. */
  zoom?: number;
  /** The feature found, for its popup (layer sources). */
  feature?: IdentifiedFeature;
}

/** What a search runs with, besides the text. */
export interface SearchRequest {
  text: string;
  signal: AbortSignal;
  /** The map on screen as `[west, south, east, north]`, for sources limited to it. */
  mapBounds: Bounds;
}

/** A search backend. Add a provider (and a config source type) to support new backends. */
export interface SearchProvider {
  readonly title: string;
  readonly placeholder?: string;
  search(request: SearchRequest): Promise<SearchResult[]>;
}
