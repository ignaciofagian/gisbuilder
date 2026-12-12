import type { Feature } from 'geojson';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useMap } from '@/core/context';
import { resolveThemeColor } from './css-color';
import { highlightLayers, type HighlightStyle } from './highlight-style';
import { createGeoJsonOverlay, type GeoJsonOverlay } from './map-overlay';

export interface HighlightOverlayOptions extends Partial<Omit<HighlightStyle, 'halo'>> {
  /** Unique overlay id (namespaced per widget instance). */
  id: string;
}

/**
 * A temporary layer highlighting features above the map (results,
 * selections). The color defaults to the theme's primary color.
 */
export function useHighlightOverlay({
  id,
  color,
  fillOpacity,
  width,
  pointRadius,
}: HighlightOverlayOptions): {
  show: (features: readonly Feature[]) => void;
} {
  const map = useMap();
  const overlay = useRef<GeoJsonOverlay | null>(null);
  const features = useRef<readonly Feature[]>([]);

  useEffect(() => {
    const created = createGeoJsonOverlay(
      map,
      id,
      highlightLayers({
        color: color ?? resolveThemeColor('--primary', '#2563eb'),
        halo: resolveThemeColor('--background', '#ffffff'),
        ...(fillOpacity !== undefined ? { fillOpacity } : {}),
        ...(width !== undefined ? { width } : {}),
        ...(pointRadius !== undefined ? { pointRadius } : {}),
      }),
    );
    created.setData({ type: 'FeatureCollection', features: [...features.current] });
    overlay.current = created;
    return () => {
      created.remove();
      overlay.current = null;
    };
  }, [map, id, color, fillOpacity, width, pointRadius]);

  const show = useCallback((next: readonly Feature[]) => {
    features.current = next;
    overlay.current?.setData({ type: 'FeatureCollection', features: [...next] });
  }, []);

  return useMemo(() => ({ show }), [show]);
}
