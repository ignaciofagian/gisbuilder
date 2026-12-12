import type { Layer, LegendWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { LegendItems, useLayerLegendItems, useServiceLegend } from '@/components/layer-symbology';
import { useLayers, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { drawnSublayerIds, isGroupSublayer } from '@/core/layers/sublayers';
import { isLayerDrawn } from '@/core/store/viewer-store';
import type { WidgetProps } from '@/core/widgets/types';
import { isInScaleRange, isInZoomRange } from '@/lib/scale';
import { useMapZoom } from '@/lib/use-map-zoom';

export default function LegendWidget({ config }: WidgetProps<LegendWidgetConfig>) {
  const layers = useLayers();
  const zoom = useMapZoom();
  const drawnIds = useViewerStore((state) =>
    layers
      .filter((layer) => isLayerDrawn(state, layer.id))
      .map((layer) => layer.id)
      .join('\n'),
  );

  // Top-most layers first, as they are drawn on top.
  const entries = [...layers]
    .reverse()
    .filter((layer) => layer.listed)
    .filter((layer) => !config.layerIds || config.layerIds.includes(layer.id))
    .filter(
      (layer) =>
        config.includeHiddenLayers || (drawnIds.split('\n').includes(layer.id) && isInZoomRange(zoom, layer)),
    );

  return (
    <div className="space-y-4">
      {entries.map((layer) => (
        <LayerLegendSection
          key={layer.id}
          layer={layer}
          zoom={zoom}
          includeHidden={config.includeHiddenLayers}
        />
      ))}
      <EmptyLegendNote />
    </div>
  );
}

/** Shown only when no section rendered anything (sections without symbols render nothing). */
function EmptyLegendNote() {
  const { t } = useWidgetTranslation();
  return <p className="hidden text-sm text-muted-foreground only:block">{t('empty')}</p>;
}

function LayerLegendSection({
  layer,
  zoom,
  includeHidden,
}: {
  layer: Layer;
  zoom: number;
  includeHidden: boolean;
}) {
  const items = useLayerLegendItems(layer);
  const serviceLegend = useServiceLegend(layer);
  const sublayers = useViewerStore((state) => state.sublayers[layer.id]);

  if (serviceLegend && sublayers && serviceLegend.status !== 'error') {
    if (serviceLegend.status === 'loading') return null;
    const shown = includeHidden
      ? sublayers.infos.filter((info) => !isGroupSublayer(info)).map((info) => info.id)
      : drawnSublayerIds(sublayers.infos, sublayers.visible);
    const sections = sublayers.infos
      .filter((info) => shown.includes(info.id))
      .filter((info) => includeHidden || isInScaleRange(zoom, info))
      .map((info) => ({ info, items: serviceLegend.value.get(info.id) ?? [] }))
      .filter((section) => section.items.length > 0);
    if (sections.length === 0) return null;
    return (
      <section className="space-y-2">
        <h3 className="text-sm font-medium">{layer.title}</h3>
        {sections.map(({ info, items: sublayerItems }) => (
          <div key={info.id} className="space-y-1 pl-2">
            <h4 className="text-xs font-medium text-muted-foreground">{info.name}</h4>
            <LegendItems items={sublayerItems} />
          </div>
        ))}
      </section>
    );
  }

  const fallback = serviceLegend ? (layer.legend?.items ?? []) : items;
  if (fallback.length === 0) return null;
  return (
    <section className="space-y-2">
      <h3 className="text-sm font-medium">{layer.title}</h3>
      {layer.legend?.title && (
        <p className="text-xs font-medium text-muted-foreground">{layer.legend.title}</p>
      )}
      <LegendItems items={fallback} />
    </section>
  );
}
