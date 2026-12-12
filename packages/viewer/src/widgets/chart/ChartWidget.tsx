import type { Chart, ChartWidgetConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import type { LngLatBounds } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLayers, useMap, useViewerStore } from '@/core/context';
import { combineWhere, mergeLayerFilters } from '@/core/layers/filters';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { debounce, errorMessage, isAbortError } from '@/lib/async';
import type { BoundingBox } from '@/lib/geometry';
import { targetFields, type LayerTarget } from '@/lib/layer-features';
import { loadChartData, seriesFields, type ChartData } from './chart-data';
import { CHART_PALETTE, ChartView } from './ChartView';

const SETTLE_MS = 400;

function toBbox(bounds: LngLatBounds): BoundingBox {
  const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value));
  return [
    clamp(bounds.getWest(), 180),
    clamp(bounds.getSouth(), 90),
    clamp(bounds.getEast(), 180),
    clamp(bounds.getNorth(), 90),
  ];
}

/** The map extent, updated once the map settles after moving. `null` when not `enabled`. */
function useMapExtent(enabled: boolean): BoundingBox | null {
  const map = useMap();
  const [bbox, setBbox] = useState<BoundingBox>(() => toBbox(map.getBounds()));
  useEffect(() => {
    if (!enabled) return;
    const update = debounce(() => setBbox(toBbox(map.getBounds())), SETTLE_MS);
    update();
    map.on('moveend', update);
    return () => {
      update.cancel();
      map.off('moveend', update);
    };
  }, [map, enabled]);
  return enabled ? bbox : null;
}

type Loaded = { key: string; data?: ChartData; error?: string; aliases?: ReadonlyMap<string, string> };

/** Loads a chart's data again whenever the chart, its layer or the extent changes. */
function useChartData(target: LayerTarget | undefined, chart: Chart, bbox: BoundingBox | null) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = target ? JSON.stringify([chart, target.layer.id, target.sublayer ?? null, bbox]) : null;

  useEffect(() => {
    if (!target || key === null) return;
    const controller = new AbortController();
    const aliases = targetFields(target, controller.signal).then(
      (fields) =>
        new Map(
          (fields ?? []).flatMap((field) => (field.alias ? [[field.name.toLowerCase(), field.alias]] : [])),
        ),
      () => new Map<string, string>(),
    );
    Promise.all([loadChartData(target, chart, bbox, controller.signal), aliases]).then(
      ([data, names]) => setLoaded({ key, data, aliases: names }),
      (error: unknown) => {
        if (!isAbortError(error) && !controller.signal.aborted)
          setLoaded({ key, error: errorMessage(error) });
      },
    );
    return () => controller.abort();
    // The key stands for the chart, the target and the extent.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return {
    loading: loaded?.key !== key,
    ...(loaded?.data ? { data: loaded.data } : {}),
    ...(loaded?.key === key && loaded.error ? { error: loaded.error } : {}),
    aliases: loaded?.aliases ?? new Map<string, string>(),
  };
}

/**
 * Where clause of the filters other widgets put on the charted layer (filter
 * widget, time slider...), so the chart shows what the map shows.
 */
function useRuntimeWhere(layer: Layer | undefined, sublayer: number | undefined): string | undefined {
  const owners = useViewerStore((state) => (layer ? state.layerFilters[layer.id] : undefined));
  if (!layer || !owners) return undefined;
  const filter = mergeLayerFilters(Object.values(owners));
  if (!filter) return undefined;
  if (layer.source.type !== 'arcgis-map-image') return filter.where;
  if (sublayer === undefined) return undefined;
  const listed = layer.source.sublayers?.includes(sublayer) === true;
  return combineWhere(listed ? filter.where : undefined, filter.sublayerWhere?.[String(sublayer)]);
}

function ChartPanel({ chart: configured, scope }: { chart: Chart; scope: ChartWidgetConfig['scope'] }) {
  const { t, locale } = useWidgetTranslation();
  const layers = useLayers();
  const layer = layers.find((candidate) => candidate.id === configured.layerId);
  const runtimeWhere = useRuntimeWhere(layer, configured.sublayer);
  const where = combineWhere(configured.where, runtimeWhere);
  const chart: Chart = { ...configured, ...(where ? { where } : {}) };
  const target: LayerTarget | undefined = layer
    ? { layer, ...(chart.sublayer !== undefined ? { sublayer: chart.sublayer } : {}) }
    : undefined;
  const bbox = useMapExtent(scope === 'extent');
  const { data, error, loading, aliases } = useChartData(target, chart, bbox);
  const alias = (field: string): string => aliases.get(field.toLowerCase()) ?? field;

  if (!layer) {
    return <Note>{t('missingLayer', { layerId: chart.layerId })}</Note>;
  }

  const fields = seriesFields(chart);
  const seriesNames =
    chart.mode === 'field'
      ? [t(`statistic.${chart.statistic}`)]
      : fields.map((field) =>
          field === 'count'
            ? t('statistic.count')
            : chart.mode === 'category'
              ? t('statisticOf', { statistic: t(`statistic.${chart.statistic}`), field: alias(field) })
              : alias(field),
        );
  const shown: ChartData | undefined =
    data && chart.mode === 'field' ? { ...data, labels: data.labels.map(alias) } : data;
  const empty =
    shown &&
    (shown.labels.length === 0 || shown.series.every((series) => series.values.every((v) => v === null)));

  return (
    <div className="space-y-2">
      {chart.description && <p className="text-xs text-muted-foreground">{chart.description}</p>}
      {error ? (
        <Note warning>{t('failed', { message: error })}</Note>
      ) : !shown ? (
        <div className="flex h-40 items-center justify-center text-muted-foreground">
          <LoaderCircleIcon className="size-5 animate-spin" aria-label={t('loading')} />
        </div>
      ) : empty ? (
        <Note>{scope === 'extent' ? t('emptyExtent') : t('empty')}</Note>
      ) : (
        <div className={loading ? 'opacity-60 transition-opacity' : 'transition-opacity'} aria-busy={loading}>
          <ChartView
            data={shown}
            type={chart.type}
            colors={chart.colors?.length ? chart.colors : CHART_PALETTE}
            seriesNames={seriesNames}
            showValues={chart.showValues}
            locale={locale}
            emptyLabel={t('noValue')}
          />
        </div>
      )}
      {shown && shown.omitted > 0 && (
        <p className="text-[11px] text-muted-foreground">{t('omitted', { count: shown.omitted })}</p>
      )}
      {shown?.truncated && <p className="text-[11px] text-muted-foreground">{t('truncated')}</p>}
    </div>
  );
}

function Note({ children, warning = false }: { children: string; warning?: boolean }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted-foreground">
      {warning && <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" />}
      {children}
    </p>
  );
}

export default function ChartWidget({ config }: WidgetProps<ChartWidgetConfig>) {
  const { t } = useWidgetTranslation();
  const [selected, setSelected] = useState(0);
  const index = Math.min(selected, config.charts.length - 1);
  const chart = config.charts[index]!;

  return (
    <div className="space-y-3 p-3">
      {config.charts.length > 1 ? (
        <Select value={String(index)} onValueChange={(value) => setSelected(Number(value))}>
          <SelectTrigger className="w-full" aria-label={t('chart')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {config.charts.map((candidate, position) => (
              <SelectItem key={position} value={String(position)}>
                {candidate.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <h3 className="text-sm font-medium">{chart.title}</h3>
      )}
      <ChartPanel key={index} chart={chart} scope={config.scope} />
    </div>
  );
}
