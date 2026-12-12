import type { Layer, LegendItem } from '@ignaciofagian/gisbuilder-config';
import { getFeatureLayerLegend, getServiceLegend, type ServiceLegend } from '@/lib/arcgis-legend';
import { useMemo } from 'react';
import { useViewerStore } from '@/core/context';
import { rendererLegendItems, type EsriDrawingInfo } from '@/lib/esri-symbols';
import { trimTrailingSlash } from '@/lib/url';
import { usePromise, type PromiseState } from '@/lib/use-promise';
import { LegendSwatch } from './legend-swatch';

/*
 * Where a layer's symbols come from: the config `legend` when it has one;
 * otherwise the service renderer for ArcGIS feature layers. Map image layers
 * have a legend per sub-layer, read from the service or from the configured
 * sub-layer symbology overrides (`useServiceLegend`),
 * with the config legend as a fallback when the service cannot answer.
 */

const NO_IDS: readonly number[] = [];

/**
 * The legend of a map service layer per sub-layer, or `null` for other layers:
 * the service `legend` operation, with the renderer of each sub-layer the
 * server draws with a configured `sublayerDrawingInfo` instead.
 */
export function useServiceLegend(layer: Layer): PromiseState<ServiceLegend> | null {
  const source = layer.source.type === 'arcgis-map-image' ? layer.source : null;
  const state = usePromise(source?.url ?? null, getServiceLegend);
  const custom = useViewerStore((viewer) => viewer.sublayers[layer.id]?.customSymbology ?? NO_IDS);
  const merged = useMemo((): PromiseState<ServiceLegend> => {
    if (state.status !== 'ready' || !source?.sublayerDrawingInfo || custom.length === 0) return state;
    const legend = new Map(state.value);
    const serviceUrl = trimTrailingSlash(source.url);
    for (const id of custom) {
      const drawingInfo = source.sublayerDrawingInfo[String(id)] as EsriDrawingInfo | undefined;
      const items = rendererLegendItems(drawingInfo?.renderer, `${serviceUrl}/${id}`);
      if (items.length > 0) legend.set(id, items);
    }
    return { status: 'ready', value: legend };
  }, [state, source, custom]);
  return source ? merged : null;
}

const NO_ITEMS: readonly LegendItem[] = [];

/** Legend items of a layer that is not a map service (config legend, or the feature layer renderer). */
export function useLayerLegendItems(layer: Layer): readonly LegendItem[] {
  const configured = layer.legend?.items ?? NO_ITEMS;
  const rendererUrl =
    configured.length === 0 && layer.source.type === 'arcgis-feature' ? layer.source.url : null;
  const derived = usePromise(rendererUrl, getFeatureLayerLegend);
  if (configured.length > 0 || !rendererUrl) return configured;
  return derived.status === 'ready' ? derived.value : NO_ITEMS;
}

/** A list of legend items: swatch and label per item. */
export function LegendItems({ items }: { items: readonly LegendItem[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="space-y-1">
      {items.map((item, index) => (
        <li key={`${item.label}-${index}`} className="flex items-center gap-2 text-xs">
          <LegendSwatch symbol={item.symbol} />
          <span className="min-w-0 break-words">{item.label}</span>
        </li>
      ))}
    </ul>
  );
}
