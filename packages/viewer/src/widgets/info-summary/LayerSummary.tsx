import type { InfoSummaryLayer, Layer } from '@ignaciofagian/gisbuilder-config';
import { ChevronRightIcon, LoaderCircleIcon, TriangleAlertIcon } from 'lucide-react';
import { useId, useMemo } from 'react';
import { useLayerLegendItems, useServiceLegend } from '@/components/layer-symbology';
import { LegendSwatch } from '@/components/legend-swatch';
import { useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { isLayerDrawn } from '@/core/store/viewer-store';
import type { BoundingBox } from '@/lib/geometry';
import { toDisplayFields } from '@/lib/layer-features';
import { isInZoomRange } from '@/lib/scale';
import { cn } from '@/lib/utils';
import { toResultItems, type ResultItem } from '@/widgets/query/result-items';
import {
  featureTitleTemplate,
  isSublayerShown,
  layerSymbol,
  mergeFields,
  popupFields,
  sortFieldOf,
  unlistedCount,
} from './summary';
import { useLayerSummary } from './use-layer-summary';

export interface LayerSummaryProps {
  entry: InfoSummaryLayer;
  layer: Layer;
  zoom: number;
  /** The panel is open: hidden panels do not query. */
  panelOpen: boolean;
  bbox: BoundingBox | null;
  showCount: boolean;
  maxFeatures: number;
  refreshKey: number;
  expanded: boolean;
  onToggle: () => void;
  focusedKey: string | null;
  onFocus: (item: ResultItem) => void;
}

/** The symbol of the summarized layer (or sub-layer), from its legend. */
function useLayerSymbol(layer: Layer, sublayer: number | undefined) {
  const items = useLayerLegendItems(layer);
  const serviceLegend = useServiceLegend(layer);
  if (!serviceLegend) return layerSymbol(items);
  const sublayerItems =
    serviceLegend.status === 'ready' && sublayer !== undefined
      ? serviceLegend.value.get(sublayer)
      : undefined;
  return layerSymbol(sublayerItems ?? layer.legend?.items);
}

/**
 * One summarized layer: symbol, title and feature count, expandable into the
 * list of its features. Hidden layers stay listed, dimmed, and are not queried.
 */
export function LayerSummary({
  entry,
  layer,
  zoom,
  panelOpen,
  bbox,
  showCount,
  maxFeatures,
  refreshKey,
  expanded,
  onToggle,
  focusedKey,
  onFocus,
}: LayerSummaryProps) {
  const { t, locale } = useWidgetTranslation();
  const listId = useId();
  const symbol = useLayerSymbol(layer, entry.sublayer);
  const sublayerName = useViewerStore((state) =>
    entry.sublayer === undefined
      ? undefined
      : state.sublayers[layer.id]?.infos.find((info) => info.id === entry.sublayer)?.name,
  );
  const shown = useViewerStore(
    (state) =>
      isLayerDrawn(state, layer.id) &&
      isInZoomRange(zoom, layer) &&
      (entry.sublayer === undefined || isSublayerShown(state.sublayers[layer.id], entry.sublayer, zoom)),
  );

  const titleTemplate = featureTitleTemplate(entry, layer);
  const orderBy = sortFieldOf(titleTemplate);
  const summary = useLayerSummary(
    { layer, ...(entry.sublayer !== undefined ? { sublayer: entry.sublayer } : {}) },
    {
      active: panelOpen && shown,
      listFeatures: expanded,
      bbox,
      maxFeatures,
      refreshKey,
      ...(orderBy ? { orderBy } : {}),
    },
  );

  const items = useMemo(
    () =>
      summary.features
        ? toResultItems(summary.features, {
            titleTemplate,
            detailFields: entry.fields,
            fields: mergeFields(popupFields(entry, layer), toDisplayFields(summary.fields)),
            locale,
            untitled: (position) => t('untitledFeature', { position }),
          })
        : [],
    [summary.features, summary.fields, entry, layer, titleTemplate, locale, t],
  );

  const title = entry.title ?? sublayerName ?? layer.title;
  const more = unlistedCount(summary.count, items.length);

  return (
    <li className={cn('rounded-lg border bg-card', !shown && 'opacity-60')}>
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={listId}
        onClick={onToggle}
        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        <ChevronRightIcon
          className={cn(
            'size-4 shrink-0 text-muted-foreground transition-transform',
            expanded && 'rotate-90',
          )}
          aria-hidden="true"
        />
        {symbol ? <LegendSwatch symbol={symbol} size={16} /> : <span className="size-4 shrink-0" />}
        <span className="min-w-0 flex-1 truncate font-medium">{title}</span>
        {!shown ? (
          <span className="shrink-0 text-xs text-muted-foreground">{t('hidden')}</span>
        ) : summary.loading ? (
          <LoaderCircleIcon
            className="size-4 shrink-0 animate-spin text-muted-foreground"
            aria-hidden="true"
          />
        ) : showCount && summary.count !== undefined ? (
          <span
            className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-xs font-semibold tabular-nums"
            aria-label={t('count', { count: summary.count, formatted: summary.count.toLocaleString(locale) })}
          >
            {summary.count.toLocaleString(locale)}
          </span>
        ) : null}
      </button>

      {expanded && (
        <div id={listId} className="space-y-1 border-t px-2.5 py-2">
          {!shown ? (
            <p className="text-xs text-muted-foreground">{t('hiddenNote')}</p>
          ) : summary.error ? (
            <p role="alert" className="flex items-start gap-2 text-xs text-destructive">
              <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {t('failed', { message: summary.error })}
            </p>
          ) : summary.features && items.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('empty')}</p>
          ) : (
            <FeatureList items={items} focusedKey={focusedKey} onFocus={onFocus} />
          )}
          {shown && !summary.error && more > 0 && (
            <p className="px-1 text-xs text-muted-foreground">
              {t('more', { count: more, formatted: more.toLocaleString(locale) })}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function FeatureList({
  items,
  focusedKey,
  onFocus,
}: {
  items: readonly ResultItem[];
  focusedKey: string | null;
  onFocus: (item: ResultItem) => void;
}) {
  const { t } = useWidgetTranslation();
  if (items.length === 0) return null;
  return (
    <ul className="space-y-0.5" aria-label={t('features')}>
      {items.map((item) => {
        const focused = item.key === focusedKey;
        return (
          <li key={item.key}>
            <button
              type="button"
              aria-current={focused || undefined}
              onClick={() => onFocus(item)}
              className={cn(
                'w-full rounded-md px-2 py-1.5 text-left text-sm transition-colors',
                'hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                focused && 'bg-primary/10 text-primary',
              )}
            >
              <span className="block truncate">{item.title}</span>
              {item.details.length > 0 && (
                <dl className="mt-0.5 grid grid-cols-[auto_1fr] gap-x-2 text-xs text-muted-foreground">
                  {item.details.map((detail) => (
                    <div key={detail.label} className="contents">
                      <dt>{detail.label}</dt>
                      <dd className="truncate text-foreground/80">{detail.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
