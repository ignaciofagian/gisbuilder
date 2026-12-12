import type { Layer, TimeSliderLayer } from '@ignaciofagian/gisbuilder-config';
import type { LayerFilter } from '@/core/layers/filters';
import { arcgisRequest, getFeatureLayerInfo } from '@/lib/arcgis-rest';
import { trimTrailingSlash } from '@/lib/url';
import { esriInterval, timeWhere, type TimeExtent, type TimeInterval } from './time';

/** Time settings of an ArcGIS layer (`timeInfo` in its service description). */
interface EsriTimeInfo {
  startTimeField?: string | null;
  endTimeField?: string | null;
  timeExtent?: readonly (number | null)[] | null;
  /** Service level: the suggested step. */
  defaultTimeInterval?: number;
  defaultTimeIntervalUnits?: string;
  /** Layer level: the suggested step. */
  timeInterval?: number;
  timeIntervalUnits?: string;
}

/** A layer (or sub-layer) the slider filters, with its time fields. */
export interface TimeTarget {
  layerId: string;
  sublayer?: number;
  title: string;
  startField: string;
  endField?: string;
  extent?: TimeExtent;
  interval?: TimeInterval;
}

export interface ResolvedTimeLayers {
  targets: TimeTarget[];
  /** Configured layers that could not be used, with the reason. */
  problems: { layerId: string; sublayer?: number; reason: 'missing' | 'not-time-aware' | 'failed' }[];
}

function layerUrl(layer: Layer, sublayer: number | undefined): string | undefined {
  const { source } = layer;
  if (source.type === 'arcgis-feature') return source.url;
  if (source.type === 'arcgis-map-image' && sublayer !== undefined)
    return `${trimTrailingSlash(source.url)}/${sublayer}`;
  return undefined;
}

function toExtent(timeInfo: EsriTimeInfo): TimeExtent | undefined {
  const [start, end] = timeInfo.timeExtent ?? [];
  if (typeof start !== 'number' || typeof end !== 'number' || !(end >= start)) return undefined;
  return { start, end };
}

async function readTarget(
  layer: Layer,
  configured: Partial<TimeSliderLayer>,
  signal: AbortSignal,
): Promise<TimeTarget | null> {
  const url = layerUrl(layer, configured.sublayer);
  if (!url) return null;
  const info = (await getFeatureLayerInfo(url, signal)) as { name?: string; timeInfo?: EsriTimeInfo };
  const timeInfo = info.timeInfo ?? {};
  const startField = configured.startField ?? timeInfo.startTimeField ?? timeInfo.endTimeField ?? undefined;
  if (!startField) return null;
  const endField =
    configured.endField ??
    (timeInfo.endTimeField && timeInfo.endTimeField !== startField ? timeInfo.endTimeField : undefined);
  const extent = toExtent(timeInfo);
  const interval = esriInterval(
    timeInfo.defaultTimeInterval ?? timeInfo.timeInterval,
    timeInfo.defaultTimeIntervalUnits ?? timeInfo.timeIntervalUnits,
  );
  return {
    layerId: layer.id,
    ...(configured.sublayer !== undefined ? { sublayer: configured.sublayer } : {}),
    title:
      configured.sublayer !== undefined && info.name
        ? `${layer.title ?? layer.id} - ${info.name}`
        : (layer.title ?? layer.id),
    startField,
    ...(endField ? { endField } : {}),
    ...(extent ? { extent } : {}),
    ...(interval ? { interval } : {}),
  };
}

/** Sub-layers of a map image layer: the listed ones, or every feature layer of the service. */
async function mapImageSublayers(layer: Layer, signal: AbortSignal): Promise<number[]> {
  if (layer.source.type !== 'arcgis-map-image') return [];
  if (layer.source.sublayers?.length) return [...layer.source.sublayers];
  const service = await arcgisRequest<{
    layers?: { id: number; type?: string; subLayerIds?: number[] | null }[];
  }>(trimTrailingSlash(layer.source.url), {}, signal);
  return (service.layers ?? [])
    .filter((entry) => !entry.subLayerIds?.length && (entry.type ?? 'Feature Layer') === 'Feature Layer')
    .map((entry) => entry.id);
}

/**
 * The layers the slider filters: the configured ones, or every ArcGIS layer
 * of the map whose service has time settings.
 */
export async function resolveTimeLayers(
  layers: readonly Layer[],
  configured: readonly TimeSliderLayer[] | undefined,
  signal: AbortSignal,
): Promise<ResolvedTimeLayers> {
  const result: ResolvedTimeLayers = { targets: [], problems: [] };

  if (configured) {
    await Promise.all(
      configured.map(async (entry) => {
        const sublayer = entry.sublayer !== undefined ? { sublayer: entry.sublayer } : {};
        const layer = layers.find((candidate) => candidate.id === entry.layerId);
        if (!layer) return result.problems.push({ layerId: entry.layerId, ...sublayer, reason: 'missing' });
        try {
          const target = await readTarget(layer, entry, signal);
          if (target) result.targets.push(target);
          else result.problems.push({ layerId: entry.layerId, ...sublayer, reason: 'not-time-aware' });
        } catch (error) {
          if (signal.aborted) throw error;
          result.problems.push({ layerId: entry.layerId, ...sublayer, reason: 'failed' });
        }
      }),
    );
  } else {
    await Promise.all(
      layers.map(async (layer) => {
        try {
          const sublayers =
            layer.source.type === 'arcgis-map-image'
              ? await mapImageSublayers(layer, signal)
              : layer.source.type === 'arcgis-feature'
                ? [undefined]
                : [];
          const targets = await Promise.all(
            sublayers.map((sublayer) =>
              readTarget(layer, sublayer !== undefined ? { sublayer } : {}, signal).catch(() => null),
            ),
          );
          for (const target of targets) if (target) result.targets.push(target);
        } catch (error) {
          // A layer that cannot be read is simply not time-aware here.
          if (signal.aborted) throw error;
        }
      }),
    );
  }

  // Keep the map's layer order, whatever order the requests finished in.
  const order = new Map(layers.map((layer, index) => [layer.id, index]));
  result.targets.sort(
    (a, b) =>
      (order.get(a.layerId) ?? 0) - (order.get(b.layerId) ?? 0) || (a.sublayer ?? -1) - (b.sublayer ?? -1),
  );
  return result;
}

/** The union of the targets' time extents, or `undefined` when none is known. */
export function combinedExtent(targets: readonly TimeTarget[]): TimeExtent | undefined {
  const extents = targets.flatMap((target) => (target.extent ? [target.extent] : []));
  if (extents.length === 0) return undefined;
  return {
    start: Math.min(...extents.map((extent) => extent.start)),
    end: Math.max(...extents.map((extent) => extent.end)),
  };
}

/** The layer filters that show the features of `[from, to)` (to included when `includeEnd`), per layer id. */
export function timeFilters(
  targets: readonly TimeTarget[],
  from: number,
  to: number,
  includeEnd: boolean,
): Map<string, LayerFilter> {
  const filters = new Map<string, LayerFilter>();
  for (const target of targets) {
    const where = timeWhere(target, from, to, includeEnd);
    const current = filters.get(target.layerId) ?? {};
    if (target.sublayer === undefined) {
      filters.set(target.layerId, { ...current, where });
    } else {
      filters.set(target.layerId, {
        ...current,
        sublayerWhere: { ...current.sublayerWhere, [String(target.sublayer)]: where },
      });
    }
  }
  return filters;
}
