import type { Feature } from 'geojson';
import { useCallback, useEffect, useRef } from 'react';
import { useMap } from '@/core/context';
import { resolveThemeColor } from '@/lib/css-color';
import { createGeoJsonOverlay, type GeoJsonOverlay } from '@/lib/map-overlay';

/** Draws the selected feature above the map layers in the theme's primary color. */
export function useFeatureHighlight(overlayId: string): {
  highlight: (feature: Feature | null) => void;
} {
  const map = useMap();
  const overlay = useRef<GeoJsonOverlay | null>(null);

  useEffect(() => {
    const color = resolveThemeColor('--primary', '#2563eb');
    const halo = resolveThemeColor('--background', '#ffffff');
    const created = createGeoJsonOverlay(map, overlayId, [
      {
        id: 'fill',
        type: 'fill',
        filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]],
        paint: { 'fill-color': color, 'fill-opacity': 0.2 },
      },
      {
        id: 'casing',
        type: 'line',
        filter: [
          'in',
          ['geometry-type'],
          ['literal', ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']],
        ],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': halo, 'line-width': 6, 'line-opacity': 0.9 },
      },
      {
        id: 'line',
        type: 'line',
        filter: [
          'in',
          ['geometry-type'],
          ['literal', ['LineString', 'MultiLineString', 'Polygon', 'MultiPolygon']],
        ],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': color, 'line-width': 3 },
      },
      {
        id: 'point',
        type: 'circle',
        filter: ['in', ['geometry-type'], ['literal', ['Point', 'MultiPoint']]],
        paint: {
          'circle-radius': 9,
          'circle-color': color,
          'circle-opacity': 0.35,
          'circle-stroke-color': color,
          'circle-stroke-width': 3,
        },
      },
    ]);
    overlay.current = created;
    return () => {
      created.remove();
      overlay.current = null;
    };
  }, [map, overlayId]);

  const highlight = useCallback((feature: Feature | null) => {
    if (!overlay.current) return;
    if (feature) overlay.current.setData({ type: 'FeatureCollection', features: [feature] });
    else overlay.current.clear();
  }, []);

  return { highlight };
}
