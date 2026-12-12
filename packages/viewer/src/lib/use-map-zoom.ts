import { useEffect, useState } from 'react';
import { useMap } from '@/core/context';

/** The map zoom, updated after every zoom change (for scale dependent UI). */
export function useMapZoom(): number {
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useEffect(() => {
    const update = (): void => setZoom(map.getZoom());
    update();
    map.on('zoomend', update);
    return () => {
      map.off('zoomend', update);
    };
  }, [map]);
  return zoom;
}
