import type { Layer } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, Trash2Icon, TriangleAlertIcon, ZoomInIcon } from 'lucide-react';
import { useId, useMemo } from 'react';
import { toast } from 'sonner';
import { LegendSwatch } from '@/components/legend-swatch';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLayers, useMapController, useRuntimeLayerIds, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { errorMessage } from '@/lib/async';
import { fitMapToBounds } from '@/lib/geometry';
import { inlineFeatureCount, layerBounds } from './datasets';

/** Every layer added at runtime, newest first, with zoom and remove actions. */
export function AddedLayerList() {
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  const headingId = useId();
  const { t } = useWidgetTranslation();
  const added = useMemo(
    () => layers.filter((layer) => runtimeIds.includes(layer.id)).reverse(),
    [layers, runtimeIds],
  );

  if (added.length === 0) return null;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t('addedList.heading')}
      </h3>
      <ul className="space-y-1.5">
        {added.map((layer) => (
          <AddedLayerItem key={layer.id} layer={layer} />
        ))}
      </ul>
    </section>
  );
}

function AddedLayerItem({ layer }: { layer: Layer }) {
  const controller = useMapController();
  const { t, locale } = useWidgetTranslation();
  const state = useViewerStore((viewer) => viewer.layers[layer.id]);
  const symbol = layer.legend?.items[0]?.symbol;
  const count = inlineFeatureCount(layer);

  const zoom = async (): Promise<void> => {
    try {
      const bounds = await layerBounds(layer);
      if (bounds) fitMapToBounds(controller.map, bounds);
      else toast.info(t('toast.extentUnknown', { title: layer.title }));
    } catch (error) {
      toast.error(t('toast.zoomFailed'), { description: errorMessage(error) });
    }
  };

  return (
    <li className="flex items-center gap-2 rounded-lg border bg-card px-2.5 py-2 text-card-foreground">
      {symbol && <LegendSwatch symbol={symbol} />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium" title={layer.title}>
          {layer.title}
        </p>
        <p className="text-xs text-muted-foreground">
          {state?.status === 'error'
            ? t('addedList.loadFailed')
            : count !== undefined
              ? t('featureCount', { count, formatted: count.toLocaleString(locale) })
              : layer.source.type === 'arcgis-feature'
                ? t('addedList.arcgisLayer')
                : t('addedList.remoteData')}
        </p>
      </div>
      {state?.status === 'loading' && (
        <LoaderCircleIcon
          className="size-4 animate-spin text-muted-foreground"
          aria-label={t('addedList.loading')}
        />
      )}
      {state?.status === 'error' && (
        <TriangleAlertIcon
          className="size-4 text-destructive"
          aria-label={state.error ?? t('addedList.layerError')}
        />
      )}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('addedList.zoomTo', { title: layer.title })}
            onClick={() => void zoom()}
          >
            <ZoomInIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('addedList.zoomToLayer')}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-7 text-muted-foreground hover:text-destructive"
            aria-label={t('addedList.remove', { title: layer.title })}
            onClick={() => controller.layers.removeLayer(layer.id)}
          >
            <Trash2Icon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>{t('addedList.removeLayer')}</TooltipContent>
      </Tooltip>
    </li>
  );
}
