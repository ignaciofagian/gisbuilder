import { useEffect, useState } from 'react';
import { useMap } from '@/core/context';
import { debounce } from '@/lib/async';
import type { BoundingBox } from '@/lib/geometry';

/** Wait after the map stops moving before reporting the new extent. */
const SETTLE_MS = 400;

interface LngLatBoundsLike {
  getWest(): number;
  getSouth(): number;
  getEast(): number;
  getNorth(): number;
}

/**
 * The map extent as a WGS84 box with longitudes between -180 and 180, also when
 * the map was panned into another copy of the world. A view showing the whole
 * world is widened to every longitude.
 */
export function viewExtent(bounds: LngLatBoundsLike): BoundingBox {
  const south = Math.max(bounds.getSouth(), -90);
  const north = Math.min(bounds.getNorth(), 90);
  const west = bounds.getWest();
  const east = bounds.getEast();
  if (east - west >= 360) return [-180, south, 180, north];
  if (west >= -180 && east <= 180) return [west, south, east, north];
  const wrappedWest = ((((west + 180) % 360) + 360) % 360) - 180;
  const wrappedEast = wrappedWest + (east - west);
  return [wrappedWest, south, wrappedEast > 180 ? wrappedEast - 360 : wrappedEast, north];
}

/**
 * The map extent, updated once the map settles after moving (debounced, so
 * panning or zooming in steps reports once). `null` when `enabled` is false,
 * for widgets that can also cover every feature.
 */
export function useMapExtent(enabled: boolean): BoundingBox | null {
  const map = useMap();
  const [bbox, setBbox] = useState<BoundingBox>(() => viewExtent(map.getBounds()));

  useEffect(() => {
    if (!enabled) return;
    const update = debounce(() => setBbox(viewExtent(map.getBounds())), SETTLE_MS);
    update();
    map.on('moveend', update);
    return () => {
      update.cancel();
      map.off('moveend', update);
    };
  }, [map, enabled]);

  return enabled ? bbox : null;
}
