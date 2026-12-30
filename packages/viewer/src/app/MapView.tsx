import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useViewerContext } from '@/core/context';
import { setActiveViewerI18n, useCoreTranslation, useI18nInstance } from '@/core/i18n';
import { MapController } from '@/core/map/map-controller';
import { PopupController } from '@/core/popup/popup-controller';
import { errorMessage } from '@/lib/async';

export interface MapViewProps {
  onReady: (controller: MapController | null) => void;
  /** Open at the config's initial view even when the page URL gives one. */
  ignoreUrlView?: boolean;
}

/**
 * Hosts the MapLibre canvas and owns the map engine lifecycle. The map is built
 * from the config at mount time: later config changes that do not touch the map
 * (theme, widgets...) never recreate it. Remount the viewer to rebuild the map.
 */
export function MapView({ onReady, ignoreUrlView = false }: MapViewProps) {
  const [ignoreUrl] = useState(ignoreUrlView);
  const { config: currentConfig, store, layerAdapters } = useViewerContext();
  const [config] = useState(currentConfig);
  const containerRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const { t } = useCoreTranslation();
  const i18n = useI18nInstance();

  // The sign-in prompt renders in its own React root: give it this viewer's language.
  useEffect(() => setActiveViewerI18n(i18n), [i18n]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    let controller: MapController | null = null;
    let popups: PopupController | null = null;

    MapController.create({
      container,
      config,
      store,
      layerAdapters,
      i18n,
      ignoreUrlView: ignoreUrl,
      onError: (message) => toast.error(message),
    })
      .then((created) => {
        if (cancelled) {
          created.destroy();
          return;
        }
        controller = created;
        popups = new PopupController(created, i18n, store);
        onReady(created);
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(errorMessage(reason));
      });

    return () => {
      cancelled = true;
      popups?.destroy();
      controller?.destroy();
      onReady(null);
    };
  }, [config, store, layerAdapters, onReady, i18n, ignoreUrl]);

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="absolute inset-0" />
      {error && (
        <div className="absolute inset-0 flex items-center justify-center bg-background/80 p-6">
          <p role="alert" className="flex max-w-md items-center gap-2 text-sm text-destructive">
            <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
            {t('map.createError', { message: error })}
          </p>
        </div>
      )}
    </div>
  );
}
