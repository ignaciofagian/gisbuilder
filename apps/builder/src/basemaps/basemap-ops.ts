import type { AppConfigInput, BasemapInput } from '@ignaciofagian/gisbuilder-config';
import { uniqueId } from '~/state/layer-ops';

/**
 * Pure operations on `map.basemaps` (the gallery, in order) and
 * `map.activeBasemapId` (the one the app opens with).
 */
const basemapsOf = (document: AppConfigInput): BasemapInput[] => document.map.basemaps ?? [];

const withBasemaps = (
  document: AppConfigInput,
  basemaps: BasemapInput[],
  activeBasemapId = document.map.activeBasemapId,
): AppConfigInput => ({
  ...document,
  map: { ...document.map, basemaps, activeBasemapId },
});

/** Adds a basemap at the end of the gallery; returns its (unique) id. */
export function addBasemap(document: AppConfigInput, basemap: BasemapInput): [AppConfigInput, string] {
  const id = uniqueId(
    basemapsOf(document).map((item) => item.id),
    basemap.id || basemap.title,
  );
  const next = [...basemapsOf(document), { ...basemap, id }];
  // The first basemap of an app is its default.
  return [withBasemaps(document, next, next.length === 1 ? id : document.map.activeBasemapId), id];
}

export function updateBasemap(
  document: AppConfigInput,
  id: string,
  change: Partial<BasemapInput>,
): AppConfigInput {
  return withBasemaps(
    document,
    basemapsOf(document).map((basemap) =>
      basemap.id === id ? ({ ...basemap, ...change } as BasemapInput) : basemap,
    ),
  );
}

/** Removes a basemap; the last one cannot go. A removed default passes to the first remaining one. */
export function removeBasemap(document: AppConfigInput, id: string): AppConfigInput {
  const next = basemapsOf(document).filter((basemap) => basemap.id !== id);
  if (next.length === 0) return document;
  const active = document.map.activeBasemapId === id ? next[0]!.id : document.map.activeBasemapId;
  return withBasemaps(document, next, active);
}

export function setDefaultBasemap(document: AppConfigInput, id: string): AppConfigInput {
  return withBasemaps(document, basemapsOf(document), id);
}

/** Moves a basemap before another one (or last): the gallery order. */
export function placeBasemap(document: AppConfigInput, id: string, beforeId: string | null): AppConfigInput {
  const list = basemapsOf(document);
  const moving = list.find((basemap) => basemap.id === id);
  if (!moving || id === beforeId) return document;
  const rest = list.filter((basemap) => basemap.id !== id);
  const index = beforeId === null ? -1 : rest.findIndex((basemap) => basemap.id === beforeId);
  rest.splice(index < 0 ? rest.length : index, 0, moving);
  return withBasemaps(document, rest);
}

export function shiftBasemap(document: AppConfigInput, id: string, direction: -1 | 1): AppConfigInput {
  const ids = basemapsOf(document).map((basemap) => basemap.id);
  const index = ids.indexOf(id);
  const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return document;
  return placeBasemap(document, id, direction === -1 ? ids[target]! : (ids[target + 1] ?? null));
}

/** A basemap from a link: tile templates (`{z}/{x}/{y}`) are raster, anything else a style. */
export function basemapFromUrl(url: string, title: string): BasemapInput {
  const trimmed = url.trim();
  return /\{z\}/i.test(trimmed)
    ? { id: title, title, source: { type: 'raster', tiles: [trimmed] } }
    : { id: title, title, source: { type: 'style', url: trimmed } };
}

/** The first URL of a basemap (tile template or style), for display and matching. */
export const basemapUrl = (basemap: BasemapInput): string =>
  basemap.source.type === 'raster' ? (basemap.source.tiles[0] ?? '') : basemap.source.url;
