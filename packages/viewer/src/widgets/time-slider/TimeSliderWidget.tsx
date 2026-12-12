import type { TimeSliderWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import {
  LoaderCircleIcon,
  PauseIcon,
  PlayIcon,
  SkipBackIcon,
  SkipForwardIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { MapControlSurface } from '@/components/map-control';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useLayers, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { useWidgetVisible } from '@/core/widgets/visibility';
import { errorMessage } from '@/lib/async';
import { cn } from '@/lib/utils';
import {
  alignToUnit,
  autoInterval,
  formatTime,
  stepBoundaries,
  type TimeExtent,
  type TimeInterval,
} from './time';
import { combinedExtent, resolveTimeLayers, timeFilters, type ResolvedTimeLayers } from './time-layers';

type LoadState =
  { status: 'loading' } | { status: 'error'; message: string } | ({ status: 'ready' } & ResolvedTimeLayers);

/** Reads the time settings of the layers again only when the set of layers changes. */
function useTimeLayers(config: TimeSliderWidgetConfig): LoadState {
  const layers = useLayers();
  const layerKey = layers.map((layer) => layer.id).join('|');
  const configuredKey = JSON.stringify(config.layers ?? null);
  const [state, setState] = useState<{ key: string; value: LoadState } | null>(null);
  const key = `${layerKey}#${configuredKey}`;

  useEffect(() => {
    const controller = new AbortController();
    resolveTimeLayers(layers, config.layers, controller.signal).then(
      (resolved) => setState({ key, value: { status: 'ready', ...resolved } }),
      (error: unknown) => {
        if (!controller.signal.aborted)
          setState({ key, value: { status: 'error', message: errorMessage(error) } });
      },
    );
    return () => controller.abort();
    // `layers` changes identity on every visibility or opacity change; the key tracks what matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return state?.key === key ? state.value : { status: 'loading' };
}

/** The widget's box: a map control surface, or plain content inside a panel. */
function Frame({
  compact,
  className,
  children,
}: {
  compact: boolean;
  className?: string;
  children: ReactNode;
}) {
  return compact ? (
    <MapControlSurface className={className}>{children}</MapControlSurface>
  ) : (
    <div className={className}>{children}</div>
  );
}

function parseTime(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const time = Date.parse(value);
  return Number.isNaN(time) ? undefined : time;
}

export default function TimeSliderWidget({ config, instance }: WidgetProps<TimeSliderWidgetConfig>) {
  const { t, locale } = useWidgetTranslation();
  const setLayerFilter = useViewerStore((state) => state.setLayerFilter);
  // A closed panel stays mounted: the layers show all their data again until it is reopened, as in WAB.
  const visible = useWidgetVisible();
  const loaded = useTimeLayers(config);
  const targets = loaded.status === 'ready' ? loaded.targets : [];

  const layerExtent = combinedExtent(targets);
  const start = parseTime(config.start) ?? layerExtent?.start;
  const end = parseTime(config.end) ?? layerExtent?.end;
  const extent: TimeExtent | undefined =
    start !== undefined && end !== undefined && end > start ? { start, end } : undefined;
  const interval: TimeInterval | undefined = extent
    ? (config.interval ?? targets.find((target) => target.interval)?.interval ?? autoInterval(extent))
    : undefined;

  const extentKey = extent ? `${extent.start}-${extent.end}` : '';
  const intervalKey = interval ? `${interval.value}${interval.unit}` : '';
  // A start taken from the data is rounded down to the step unit; a configured start is kept as written.
  const alignStart = config.start === undefined;
  const boundaries = useMemo(
    () =>
      extent && interval
        ? stepBoundaries(
            alignStart ? { ...extent, start: alignToUnit(extent.start, interval.unit) } : extent,
            interval,
          )
        : [],
    // The keys stand for the objects, which are rebuilt on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [extentKey, intervalKey, alignStart],
  );
  const stepCount = Math.max(0, boundaries.length - 1);

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(config.autoPlay);
  const current = Math.min(step, Math.max(0, stepCount - 1));
  const cumulative = config.mode === 'cumulative';

  // Filter the layers to the current step while the widget is on screen; remove the filters when it is closed.
  const owner = `time-slider:${instance.id}`;
  const filterKey = targets.map((target) => `${target.layerId}/${target.sublayer ?? ''}`).join('|');
  useEffect(() => {
    if (stepCount === 0 || !visible) return;
    const from = cumulative ? boundaries[0]! : boundaries[current]!;
    const to = boundaries[current + 1]!;
    const filters = timeFilters(targets, from, to, current === stepCount - 1);
    for (const [layerId, filter] of filters) setLayerFilter(layerId, owner, filter);
    return () => {
      for (const layerId of filters.keys()) setLayerFilter(layerId, owner, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterKey, boundaries, current, cumulative, owner, setLayerFilter, stepCount, visible]);

  useEffect(() => {
    // Playing pauses while the widget is closed and goes on when it is reopened.
    if (!playing || !visible || stepCount < 2) return;
    const timer = setInterval(() => {
      setStep((previous) => {
        const next = Math.min(previous, stepCount - 1) + 1;
        return next < stepCount ? next : config.loop ? 0 : previous;
      });
    }, config.playSpeed);
    return () => clearInterval(timer);
  }, [playing, visible, stepCount, config.loop, config.playSpeed]);

  // Without looping, playing stops on the last step.
  if (playing && !config.loop && stepCount > 0 && current === stepCount - 1) setPlaying(false);

  const compact = instance.placement.type === 'map-control';

  if (loaded.status === 'loading') {
    return (
      <Frame
        compact={compact}
        className={cn('flex items-center gap-2 text-muted-foreground', !compact && 'p-3 text-sm')}
      >
        <LoaderCircleIcon className="size-4 animate-spin" />
        {t('loading')}
      </Frame>
    );
  }
  if (loaded.status === 'error' || !extent || !interval || stepCount === 0) {
    const message =
      loaded.status === 'error'
        ? t('failed', { message: loaded.message })
        : targets.length === 0
          ? t('noLayers')
          : t('noExtent');
    return (
      <Frame
        compact={compact}
        className={cn('flex items-start gap-2 text-muted-foreground', !compact && 'p-3 text-sm')}
      >
        <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />
        {message}
      </Frame>
    );
  }

  const from = cumulative ? boundaries[0]! : boundaries[current]!;
  const to = boundaries[current + 1]!;
  const label = `${formatTime(from, interval, locale)} – ${formatTime(to, interval, locale)}`;
  const go = (next: number): void => {
    setPlaying(false);
    setStep(Math.max(0, Math.min(stepCount - 1, next)));
  };
  const problems = loaded.status === 'ready' ? loaded.problems : [];

  return (
    <Frame
      compact={compact}
      className={cn('space-y-1.5', compact ? 'w-80 max-w-[calc(100vw-2rem)] py-1.5' : 'space-y-3 p-3')}
    >
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={t('previous')}
          title={t('previous')}
          disabled={current === 0}
          onClick={() => go(current - 1)}
        >
          <SkipBackIcon className="size-3.5" />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={playing ? t('pause') : t('play')}
          title={playing ? t('pause') : t('play')}
          disabled={stepCount < 2}
          onClick={() => {
            if (!playing && current === stepCount - 1) setStep(0);
            setPlaying(!playing);
          }}
        >
          {playing ? <PauseIcon className="size-3.5" /> : <PlayIcon className="size-3.5" />}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="size-7"
          aria-label={t('next')}
          title={t('next')}
          disabled={current === stepCount - 1}
          onClick={() => go(current + 1)}
        >
          <SkipForwardIcon className="size-3.5" />
        </Button>
        <p
          className="ml-1 min-w-0 flex-1 truncate text-center text-xs font-medium tabular-nums"
          aria-live="polite"
        >
          {label}
        </p>
      </div>
      <Slider
        min={0}
        max={Math.max(0, stepCount - 1)}
        step={1}
        value={[current]}
        disabled={stepCount < 2}
        aria-label={t('time')}
        onValueChange={([value]) => go(value ?? 0)}
      />
      <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
        <span>{formatTime(boundaries[0]!, interval, locale)}</span>
        <span>{formatTime(boundaries[stepCount]!, interval, locale)}</span>
      </div>
      {!compact && problems.length > 0 && (
        <ul className="space-y-1 text-xs text-muted-foreground">
          {problems.map((problem) => (
            <li key={`${problem.layerId}/${problem.sublayer ?? ''}`} className="flex items-start gap-1.5">
              <TriangleAlertIcon className="mt-px size-3.5 shrink-0" />
              {t(`problem.${problem.reason}`, { layerId: problem.layerId })}
            </li>
          ))}
        </ul>
      )}
    </Frame>
  );
}
