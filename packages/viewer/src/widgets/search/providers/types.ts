import type { Bounds, LngLat } from '@ignaciofagian/gisbuilder-config';

export interface SearchResult {
  id: string;
  label: string;
  center: LngLat;
  bounds?: Bounds;
}

/** A search backend. Add a provider (and a config source type) to support new backends. */
export interface SearchProvider {
  readonly title: string;
  search(text: string, signal: AbortSignal): Promise<SearchResult[]>;
}
