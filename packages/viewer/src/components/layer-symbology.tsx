import type { Layer, LegendItem } from '@ignaciofagian/gisbuilder-config';
import { getFeatureLayerLegend, getServiceLegend, type ServiceLegend } from '@/lib/arcgis-legend';
import { usePromise, type PromiseState } from '@/lib/use-promise';
import { LegendSwatch } from './legend-swatch';

/*
 * Where a layer's symbols come from: the config `legend` when it has one;
 * otherwise the service renderer for ArcGIS feature layers. Map image layers
 * have a legend per sub-layer, read from the service (`useServiceLegend`),
 * with the config legend as a fallback when the service cannot answer.
 */

/** The `legend` operation of a map service layer, or `null` for other layers. */
export function useServiceLegend(layer: Layer): PromiseState<ServiceLegend> | null {
  const url = layer.source.type === 'arcgis-map-image' ? layer.source.url : null;
  const state = usePromise(url, getServiceLegend);
  return url ? state : null;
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
