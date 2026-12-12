import type { FullscreenWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { MaximizeIcon, MinimizeIcon } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { MapControlButton } from '@/components/map-control';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

function subscribe(onChange: () => void): () => void {
  document.addEventListener('fullscreenchange', onChange);
  return () => document.removeEventListener('fullscreenchange', onChange);
}

const isFullscreen = (): boolean => document.fullscreenElement !== null;

export default function FullscreenWidget(_props: WidgetProps<FullscreenWidgetConfig>) {
  const { t } = useWidgetTranslation();
  const active = useSyncExternalStore(subscribe, isFullscreen, () => false);
  // Browsers without the Fullscreen API (e.g. Safari on iPhone) get no button.
  if (!document.fullscreenEnabled) return null;

  const toggle = (): void => {
    // Browsers refuse full screen in some frames or without a user gesture; the button just stays as it is.
    const change = active ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => undefined);
  };

  return (
    <MapControlButton label={active ? t('exit') : t('enter')} aria-pressed={active} onClick={toggle}>
      {active ? <MinimizeIcon /> : <MaximizeIcon />}
    </MapControlButton>
  );
}
