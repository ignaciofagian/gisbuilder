import type { LocateWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, LocateFixedIcon, LocateOffIcon } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { MapControlButton } from '@/components/map-control';
import { useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

type LocateState = 'idle' | 'locating' | 'active';

function createMarkerElement(): HTMLElement {
  const element = document.createElement('div');
  element.className =
    'size-4 rounded-full border-2 border-white bg-primary shadow-[0_0_0_6px_color-mix(in_oklab,var(--primary)_25%,transparent)]';
  return element;
}

export default function LocateWidget({ config, instance }: WidgetProps<LocateWidgetConfig>) {
  const map = useMap();
  const { t } = useWidgetTranslation();
  const [state, setState] = useState<LocateState>('idle');
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const watchRef = useRef<number | null>(null);

  const stop = (): void => {
    if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
    watchRef.current = null;
    markerRef.current?.remove();
    markerRef.current = null;
    setState('idle');
  };

  useEffect(
    () => () => {
      if (watchRef.current !== null) navigator.geolocation.clearWatch(watchRef.current);
      markerRef.current?.remove();
    },
    [],
  );

  const locate = (): void => {
    if (state !== 'idle') {
      stop();
      return;
    }
    if (!('geolocation' in navigator)) {
      toast.error(t('unavailable'));
      return;
    }
    setState('locating');
    let firstFix = true;
    const onPosition = (position: GeolocationPosition): void => {
      const lngLat: [number, number] = [position.coords.longitude, position.coords.latitude];
      markerRef.current ??= new maplibregl.Marker({ element: createMarkerElement() })
        .setLngLat(lngLat)
        .addTo(map);
      markerRef.current.setLngLat(lngLat);
      if (firstFix || config.trackUser)
        map.flyTo({ center: lngLat, zoom: firstFix ? config.zoom : map.getZoom() });
      firstFix = false;
      setState('active');
    };
    const onError = (error: GeolocationPositionError): void => {
      toast.error(t('error', { message: error.message }));
      stop();
    };
    const options: PositionOptions = { enableHighAccuracy: true, timeout: 15_000 };
    if (config.trackUser) {
      watchRef.current = navigator.geolocation.watchPosition(onPosition, onError, options);
    } else {
      navigator.geolocation.getCurrentPosition(onPosition, onError, options);
    }
  };

  const label = state === 'idle' ? (instance.title ?? t('show')) : t('hide');
  return (
    <MapControlButton label={label} aria-pressed={state === 'active'} onClick={locate}>
      {state === 'locating' ? (
        <LoaderCircleIcon className="animate-spin" />
      ) : state === 'active' ? (
        <LocateOffIcon />
      ) : (
        <LocateFixedIcon />
      )}
    </MapControlButton>
  );
}
