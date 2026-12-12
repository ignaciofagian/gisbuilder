import type { Basemap } from '@ignaciofagian/gisbuilder-config';
import type { Feature, Polygon } from 'geojson';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';

/** The visible area of a map as a polygon (follows rotation and pitch). */
export function viewportPolygon(map: MapLibreMap): Feature<Polygon> {
  const canvas = map.getCanvas();
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  const corners = [
    [0, 0],
    [width, 0],
    [width, height],
    [0, height],
  ].map(([x = 0, y = 0]) => map.unproject([x, y]).toArray());
  const first = corners[0] ?? [0, 0];
  return {
    type: 'Feature',
    geometry: { type: 'Polygon', coordinates: [[...corners, first]] },
    properties: {},
  };
}

/** Zoom of the inset for a main map zoom. */
export function overviewZoom(mainZoom: number, offset: number): number {
  return Math.max(0, mainZoom - offset);
}

/** Center that moves the main map by the distance the pointer was dragged on the inset. */
export function draggedCenter(
  startCenter: [number, number],
  startPointer: [number, number],
  pointer: [number, number],
): [number, number] {
  const lng = startCenter[0] + (pointer[0] - startPointer[0]);
  const lat = Math.max(-85, Math.min(85, startCenter[1] + (pointer[1] - startPointer[1])));
  return [((((lng + 180) % 360) + 360) % 360) - 180, lat];
}

/** A style for the inset: raster basemaps become a one-layer style, style basemaps are loaded by URL. */
export function basemapStyle(basemap: Basemap): StyleSpecification | string {
  const { source } = basemap;
  if (source.type === 'style') return source.url;
  return {
    version: 8,
    sources: {
      basemap: {
        type: 'raster',
        tiles: source.tiles,
        tileSize: source.tileSize,
        ...(source.maxZoom !== undefined ? { maxzoom: source.maxZoom } : {}),
      },
    },
    layers: [{ id: 'basemap', type: 'raster', source: 'basemap' }],
  };
}
