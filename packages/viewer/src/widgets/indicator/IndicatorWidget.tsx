import type { IndicatorWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLayers } from '@/core/context';
import { combineWhere } from '@/core/layers/filters';
import { useRuntimeWhere } from '@/core/layers/use-runtime-where';
import { useMapExtent } from '@/core/map/use-map-extent';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage, isAbortError } from '@/lib/async';
import type { BoundingBox } from '@/lib/geometry';
import type { LayerTarget } from '@/lib/layer-features';
import { formatIndicatorValue, loadIndicatorValue } from './indicator-data';
import { IndicatorView } from './IndicatorView';

type Loaded = { key: string; value?: number | null; error?: string };

/** Loads the value again whenever the config, the layer filters or the extent change. */
function useIndicatorValue(
  target: LayerTarget | undefined,
  config: IndicatorWidgetConfig,
  where: string | undefined,
  bbox: BoundingBox | null,
) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = target ? JSON.stringify([config, where ?? null, target.layer.id, bbox]) : null;

  useEffect(() => {
    if (!target || key === null) return;
    const controller = new AbortController();
    loadIndicatorValue(target, config, where, bbox, controller.signal).then(
      (value) => setLoaded({ key, value }),
      (error: unknown) => {
        if (!isAbortError(error) && !controller.signal.aborted)
          setLoaded({ key, error: errorMessage(error) });
      },
    );
    return () => controller.abort();
    // The key stands for the config, the filters, the target and the extent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return {
    loading: loaded?.key !== key,
    value: loaded?.value,
    error: loaded?.key === key ? loaded.error : undefined,
  };
}

export default function IndicatorWidget({ config }: WidgetProps<IndicatorWidgetConfig>) {
  const { t, locale } = useWidgetTranslation();
  const layer = useLayers().find((candidate) => candidate.id === config.layerId);
  const runtimeWhere = useRuntimeWhere(layer, config.sublayer);
  const where = combineWhere(config.where, runtimeWhere);
  const target: LayerTarget | undefined = layer
    ? { layer, ...(config.sublayer !== undefined ? { sublayer: config.sublayer } : {}) }
    : undefined;
  const bbox = useMapExtent(config.scope === 'extent');
  const { value, error, loading } = useIndicatorValue(target, config, where, bbox);
  const format = (number: number) => formatIndicatorValue(number, config.format, locale);

  let body;
  if (!layer) {
    body = <p className="text-sm text-muted-foreground">{t('missingLayer', { layerId: config.layerId })}</p>;
  } else if (error) {
    body = (
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
        {t('failed', { message: error })}
      </p>
    );
  } else if (value === undefined) {
    body = (
      <LoaderCircleIcon className="size-5 animate-spin text-muted-foreground" aria-label={t('loading')} />
    );
  } else {
    body = (
      <div className={loading ? 'w-full opacity-60 transition-opacity' : 'w-full transition-opacity'}>
        <IndicatorView
          style={config.style}
          value={value ?? 0}
          text={value === null ? t('noValue') : format(value)}
          min={config.min}
          max={config.max}
          minText={format(config.min)}
          maxText={config.max === undefined ? '' : format(config.max)}
          color={config.color ?? 'var(--primary)'}
        />
      </div>
    );
  }

  return (
    <div
      className="flex h-full min-h-28 flex-col items-center justify-center gap-2 p-3 text-center"
      aria-busy={loading}
    >
      {config.label && <p className="text-sm">{config.label}</p>}
      {body}
    </div>
  );
}
