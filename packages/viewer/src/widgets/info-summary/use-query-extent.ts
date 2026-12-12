import { useEffect, useState } from 'react';
import { useMap } from '@/core/context';
import { debounce } from '@/lib/async';
import type { BoundingBox } from '@/lib/geometry';
import { queryExtent } from './summary';

const SETTLE_MS = 400;

/**
 * The map extent to query, updated once the map settles after moving
 * (debounced, so panning or zooming in steps queries once). `null` when
 * `enabled` is false.
 */
export function useQueryExtent(enabled: boolean): BoundingBox | null {
  const map = useMap();
  const [bbox, setBbox] = useState<BoundingBox>(() => queryExtent(map.getBounds()));

  useEffect(() => {
    if (!enabled) return;
    const update = debounce(() => setBbox(queryExtent(map.getBounds())), SETTLE_MS);
    update();
    map.on('moveend', update);
    return () => {
      update.cancel();
      map.off('moveend', update);
    };
  }, [map, enabled]);

  return enabled ? bbox : null;
}
