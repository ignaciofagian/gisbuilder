import type { InfoSummaryWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { TriangleAlertIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLayers, useMap } from '@/core/context';
import { useMapExtent } from '@/core/map/use-map-extent';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { useWidgetVisible } from '@/core/widgets/visibility';
import { fitMapToBounds } from '@/lib/geometry';
import { useHighlightOverlay } from '@/lib/use-highlight-overlay';
import { useMapZoom } from '@/lib/use-map-zoom';
import type { ResultItem } from '@/widgets/query/result-items';
import { LayerSummary } from './LayerSummary';
import { summaryLayerKey } from './summary';

interface FocusedFeature {
  layerKey: string;
  itemKey: string;
}

/** Re-renders every `seconds` while `enabled`; the returned key changes on each tick. */
function useRefreshKey(seconds: number | undefined, enabled: boolean): number {
  const [key, setKey] = useState(0);
  useEffect(() => {
    if (!seconds || !enabled) return;
    const timer = setInterval(() => setKey((value) => value + 1), seconds * 1000);
    return () => clearInterval(timer);
  }, [seconds, enabled]);
  return key;
}

export default function InfoSummaryWidget({ config, instance }: WidgetProps<InfoSummaryWidgetConfig>) {
  const map = useMap();
  const { t } = useWidgetTranslation();
  const layers = useLayers();
  const zoom = useMapZoom();
  // Closed panels and inactive tabs stay mounted: they neither query nor highlight.
  const panelOpen = useWidgetVisible();
  // Tracked while the panel is closed too, so reopening it never queries a stale (or no) extent.
  const bbox = useMapExtent(config.scope === 'extent');
  const refreshKey = useRefreshKey(config.refreshInterval, panelOpen);

  const [expanded, setExpanded] = useState<ReadonlySet<string>>(
    () => new Set(config.expanded ? config.layers.map(summaryLayerKey) : []),
  );
  const [focused, setFocused] = useState<FocusedFeature | null>(null);
  const highlight = useHighlightOverlay({
    id: `info-summary-${instance.id}-focus`,
    ...(config.highlightColor ? { color: config.highlightColor } : {}),
    width: 5,
    pointRadius: 11,
  });

  // The focused feature and its highlight belong to the open panel.
  const [wasOpen, setWasOpen] = useState(panelOpen);
  if (wasOpen !== panelOpen) {
    setWasOpen(panelOpen);
    if (!panelOpen) setFocused(null);
  }
  useEffect(() => {
    if (!panelOpen) highlight.show([]);
  }, [panelOpen, highlight]);

  const toggle = (key: string): void =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  const focus = (layerKey: string, item: ResultItem): void => {
    setFocused({ layerKey, itemKey: item.key });
    highlight.show([item.feature]);
    if (item.bounds) {
      fitMapToBounds(map, item.bounds, {
        pointZoom: config.pointZoom,
        maxZoom: Math.max(config.pointZoom, 17),
      });
    }
  };

  return (
    <ul className="space-y-2" aria-label={t('layers')}>
      {config.layers.map((entry) => {
        const key = summaryLayerKey(entry);
        const layer = layers.find((candidate) => candidate.id === entry.layerId);
        if (!layer) {
          return (
            <li key={key} role="alert" className="flex items-start gap-2 text-sm text-destructive">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('missingLayer', { layerId: entry.layerId })}
            </li>
          );
        }
        return (
          <LayerSummary
            key={key}
            entry={entry}
            layer={layer}
            zoom={zoom}
            panelOpen={panelOpen}
            bbox={bbox}
            showCount={config.showCount}
            maxFeatures={config.maxFeatures}
            refreshKey={refreshKey}
            expanded={expanded.has(key)}
            onToggle={() => toggle(key)}
            focusedKey={focused?.layerKey === key ? focused.itemKey : null}
            onFocus={(item) => focus(key, item)}
          />
        );
      })}
    </ul>
  );
}
