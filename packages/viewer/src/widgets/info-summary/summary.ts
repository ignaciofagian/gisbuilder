import type { InfoSummaryLayer, Layer, LegendSymbol, PopupField } from '@ignaciofagian/gisbuilder-config';
import { drawnSublayerIds } from '@/core/layers/sublayers';
import type { SublayerState } from '@/core/store/viewer-store';
import type { BoundingBox } from '@/lib/geometry';
import { isInScaleRange } from '@/lib/scale';

/*
 * Pure helpers of the info summary widget: the query extent, which popup
 * describes a summarized layer, and the "more features" note.
 */

interface LngLatBoundsLike {
  getWest(): number;
  getSouth(): number;
  getEast(): number;
  getNorth(): number;
}

/**
 * The map extent as a WGS84 box services accept. A view showing the whole
 * world (or wrapping around the antimeridian) is widened to every longitude.
 */
export function queryExtent(bounds: LngLatBoundsLike): BoundingBox {
  const south = Math.max(bounds.getSouth(), -90);
  const north = Math.min(bounds.getNorth(), 90);
  const west = bounds.getWest();
  const east = bounds.getEast();
  if (east - west >= 360 || west < -180 || east > 180) return [-180, south, 180, north];
  return [west, south, east, north];
}

/**
 * Whether a map image sub-layer is drawn at `zoom`: it and its parent groups
 * are visible and the zoom is in its scale range. Unknown sub-layers (the
 * service metadata is not loaded yet) count as drawn.
 */
export function isSublayerShown(state: SublayerState | undefined, sublayer: number, zoom: number): boolean {
  if (!state) return true;
  const info = state.infos.find((candidate) => candidate.id === sublayer);
  if (!info) return true;
  return drawnSublayerIds(state.infos, state.visible).includes(sublayer) && isInScaleRange(zoom, info);
}

/** Stable key of a summarized layer within the widget. */
export function summaryLayerKey(entry: Pick<InfoSummaryLayer, 'layerId' | 'sublayer'>): string {
  return entry.sublayer === undefined ? entry.layerId : `${entry.layerId}/${entry.sublayer}`;
}

/** The popup of the summarized data: the layer's own, or the sub-layer's for map image layers. */
function popupOf(layer: Layer, sublayer: number | undefined) {
  if (layer.source.type === 'arcgis-map-image') {
    return sublayer === undefined ? undefined : layer.source.sublayerPopups?.[String(sublayer)];
  }
  return layer.popup;
}

/** Title template of each listed feature: the configured one, else the popup title. */
export function featureTitleTemplate(entry: InfoSummaryLayer, layer: Layer): string | undefined {
  return entry.featureTitle ?? popupOf(layer, entry.sublayer)?.title;
}

/**
 * The field features are listed by: the first `{field}` of the title
 * template, as WAB lists them by their display field. None without a template.
 */
export function sortFieldOf(template: string | undefined): string | undefined {
  return template?.match(/\{([^{}:]+)(?::[^{}]*)?\}/)?.[1]?.trim() || undefined;
}

/** Popup field definitions (labels, formats) used to format listed values. */
export function popupFields(entry: InfoSummaryLayer, layer: Layer): PopupField[] {
  return popupOf(layer, entry.sublayer)?.fields ?? [];
}

/**
 * Merges field definitions: the popup's first (they carry the author's
 * labels and formats), then the service's for fields the popup leaves out.
 */
export function mergeFields(primary: readonly PopupField[], fallback: readonly PopupField[]): PopupField[] {
  const known = new Set(primary.map((field) => field.field.toLowerCase()));
  return [...primary, ...fallback.filter((field) => !known.has(field.field.toLowerCase()))];
}

/** Features of the layer that are counted but not listed (0 when the count is unknown). */
export function unlistedCount(count: number | undefined, listed: number): number {
  return count === undefined ? 0 : Math.max(0, count - listed);
}

/** The symbol shown next to a layer: its first legend symbol, if any. */
export function layerSymbol(
  items: readonly { symbol: LegendSymbol }[] | undefined,
): LegendSymbol | undefined {
  return items?.[0]?.symbol;
}
