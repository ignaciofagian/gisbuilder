import type { ExtentNavigateWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { ArrowLeftIcon, ArrowRightIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { MapControlButton, MapControlGroup } from '@/components/map-control';
import { useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { ViewHistory, type View } from './view-history';

export default function ExtentNavigateWidget({ config }: WidgetProps<ExtentNavigateWidgetConfig>) {
  const map = useMap();
  const { t } = useWidgetTranslation();
  const historyRef = useRef<ViewHistory | null>(null);
  // Moves caused by the buttons themselves must not be recorded.
  const navigatingRef = useRef(false);
  const [state, setState] = useState({ back: false, forward: false });

  useEffect(() => {
    const history = new ViewHistory(config.historySize);
    historyRef.current = history;
    const current = (): View => {
      const { lng, lat } = map.getCenter();
      return { center: [lng, lat], zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() };
    };
    const sync = (): void => setState({ back: history.canGoBack, forward: history.canGoForward });
    const onMoveEnd = (): void => {
      if (navigatingRef.current) navigatingRef.current = false;
      else history.push(current());
      sync();
    };
    history.push(current());
    sync();
    map.on('moveend', onMoveEnd);
    return () => {
      map.off('moveend', onMoveEnd);
    };
  }, [map, config.historySize]);

  const go = (view: View | undefined): void => {
    if (!view) return;
    navigatingRef.current = true;
    map.easeTo({ ...view, duration: 400 });
  };

  return (
    <MapControlGroup>
      <MapControlButton
        grouped
        label={t('previous')}
        disabled={!state.back}
        onClick={() => go(historyRef.current?.back())}
      >
        <ArrowLeftIcon />
      </MapControlButton>
      <MapControlButton
        grouped
        label={t('next')}
        disabled={!state.forward}
        onClick={() => go(historyRef.current?.forward())}
      >
        <ArrowRightIcon />
      </MapControlButton>
    </MapControlGroup>
  );
}
