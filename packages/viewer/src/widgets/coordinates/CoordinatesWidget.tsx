import type { CoordinatesWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import type { MapMouseEvent } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import { MapControlSurface } from '@/components/map-control';
import { useMap } from '@/core/context';
import type { WidgetProps } from '@/core/widgets/types';
import { formatCoordinates } from '@/lib/coordinates';

export default function CoordinatesWidget({ config }: WidgetProps<CoordinatesWidgetConfig>) {
  const map = useMap();
  const [position, setPosition] = useState<{ lng: number; lat: number } | null>(null);

  useEffect(() => {
    const onMove = (event: MapMouseEvent): void => setPosition(event.lngLat);
    const onLeave = (): void => setPosition(null);
    map.on('mousemove', onMove);
    map.on('mouseout', onLeave);
    return () => {
      map.off('mousemove', onMove);
      map.off('mouseout', onLeave);
    };
  }, [map]);

  if (!position) return null;
  return (
    <MapControlSurface className="font-mono tabular-nums">
      {formatCoordinates(position.lng, position.lat, config.format, config.precision)}
    </MapControlSurface>
  );
}
