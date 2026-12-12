import type { LegendWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { LayerLegend } from '@/components/layer-legend';
import { useLayers, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';

export default function LegendWidget({ config }: WidgetProps<LegendWidgetConfig>) {
  const { t } = useWidgetTranslation();
  const layers = useLayers();
  const layerStates = useViewerStore((state) => state.layers);

  // Top-most layers first, as they are drawn on top.
  const entries = [...layers]
    .reverse()
    .filter((layer) => layer.listed && layer.legend && layer.legend.items.length > 0)
    .filter((layer) => !config.layerIds || config.layerIds.includes(layer.id))
    .filter((layer) => config.includeHiddenLayers || layerStates[layer.id]?.visible);

  if (entries.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('empty')}</p>;
  }

  return (
    <div className="space-y-4">
      {entries.map((layer) => (
        <section key={layer.id} className="space-y-2">
          <h3 className="text-sm font-medium">{layer.title}</h3>
          <LayerLegend legend={layer.legend!} />
        </section>
      ))}
    </div>
  );
}
