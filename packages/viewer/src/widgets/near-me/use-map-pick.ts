import type { LngLat } from '@ignaciofagian/gisbuilder-config';
import type { MapMouseEvent } from 'maplibre-gl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMap } from '@/core/context';
import { useMapTool } from '@/lib/use-map-tool';

export interface MapPick {
  /** Waiting for a click on the map. */
  active: boolean;
  start: () => void;
  stop: () => void;
}

/**
 * Lets the user pick one location with a click on the map. Click-to-identify
 * is suspended while waiting; it stops after one click, when another map tool
 * starts, when the panel closes and on unmount.
 */
export function useMapPick(widgetId: string, onPick: (lngLat: LngLat) => void): MapPick {
  const map = useMap();
  const [active, setActive] = useState(false);
  const onPickRef = useRef(onPick);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  const onRelease = useCallback(() => setActive(false), []);
  const mapTool = useMapTool(widgetId, onRelease, true);

  useEffect(() => {
    if (!active) return;
    const canvas = map.getCanvas();
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';
    const onClick = (event: MapMouseEvent): void => {
      mapTool.release();
      onPickRef.current([event.lngLat.lng, event.lngLat.lat]);
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
      canvas.style.cursor = previousCursor;
    };
  }, [active, map, mapTool]);

  const start = useCallback(() => {
    mapTool.activate();
    setActive(true);
  }, [mapTool]);

  return { active, start, stop: mapTool.release };
}
