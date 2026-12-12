import type { Layer, SelectTool, SelectWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import type { Feature, Geometry } from 'geojson';
import {
  CircleMinusIcon,
  CirclePlusIcon,
  DownloadIcon,
  EraserIcon,
  FileJsonIcon,
  FocusIcon,
  LassoIcon,
  MousePointerClickIcon,
  PentagonIcon,
  SquareDashedIcon,
  SquareDotIcon,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useFeatureSelection,
  useLayers,
  useMapController,
  useRuntimeLayerIds,
  useViewerContext,
  useViewerStore,
} from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { downloadGeoJson } from '@/lib/download';
import { exportFeaturesCsv } from '@/lib/feature-csv';
import { boundsOf, fitMapToBounds } from '@/lib/geometry';
import { useHighlightOverlay } from '@/lib/use-highlight-overlay';
import { cn } from '@/lib/utils';
import { applySelection, intersectingKeys, selectedFeatures, type SelectionMode } from './selection';
import { useSelectTool } from './use-select-tool';

/** `labelKey`: translation key of the tool name. */
const TOOLS: Record<SelectTool, { labelKey: string; icon: LucideIcon }> = {
  rectangle: { labelKey: 'tools.rectangle', icon: SquareDashedIcon },
  polygon: { labelKey: 'tools.polygon', icon: PentagonIcon },
  lasso: { labelKey: 'tools.lasso', icon: LassoIcon },
  point: { labelKey: 'tools.point', icon: MousePointerClickIcon },
};

const MODES: { mode: SelectionMode; labelKey: string; icon: LucideIcon }[] = [
  { mode: 'new', labelKey: 'modes.new', icon: SquareDotIcon },
  { mode: 'add', labelKey: 'modes.add', icon: CirclePlusIcon },
  { mode: 'remove', labelKey: 'modes.remove', icon: CircleMinusIcon },
];

const SELECTABLE_SOURCES = new Set(['geojson', 'arcgis-feature']);

/** Vector layers the widget offers, top-most first. */
function useSelectableLayers(config: SelectWidgetConfig): Layer[] {
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  return useMemo(
    () =>
      [...layers]
        .reverse()
        .filter((layer) => SELECTABLE_SOURCES.has(layer.source.type))
        .filter((layer) => (runtimeIds.includes(layer.id) ? config.includeRuntimeLayers : layer.listed))
        .filter(
          (layer) => !config.layerIds || runtimeIds.includes(layer.id) || config.layerIds.includes(layer.id),
        ),
    [layers, runtimeIds, config.includeRuntimeLayers, config.layerIds],
  );
}

export default function SelectWidget({ config, instance }: WidgetProps<SelectWidgetConfig>) {
  const controller = useMapController();
  const { store } = useViewerContext();
  const { t, locale } = useWidgetTranslation();
  const layers = useSelectableLayers(config);
  const visibility = useViewerStore((state) => state.layers);
  const selection = useFeatureSelection();
  const panelOpen = useViewerStore((state) => state.openPanelIds.includes(instance.id));
  const [mode, setMode] = useState<SelectionMode>('new');
  const [disabledIds, setDisabledIds] = useState<ReadonlySet<string>>(
    () =>
      new Set(
        config.defaultLayerIds
          ? layers.map((layer) => layer.id).filter((id) => !config.defaultLayerIds?.includes(id))
          : [],
      ),
  );
  const overlay = useHighlightOverlay({
    id: `select-${instance.id}`,
    ...(config.highlightColor ? { color: config.highlightColor } : {}),
    fillOpacity: 0.3,
  });
  const [selectedByLayer, setSelectedByLayer] = useState<Record<string, Feature[]>>({});

  const isSelectable = useCallback(
    (layer: Layer) =>
      !disabledIds.has(layer.id) && (!config.visibleLayersOnly || visibility[layer.id]?.visible === true),
    [disabledIds, config.visibleLayersOnly, visibility],
  );

  const selectArea = useCallback(
    async (area: Geometry): Promise<void> => {
      const targets = layers.filter(isSelectable);
      if (targets.length === 0) {
        toast.info(t('toasts.noLayer'), { description: t('toasts.noLayerDescription') });
        return;
      }
      const state = store.getState();
      if (mode === 'new') state.clearSelection();
      for (const layer of targets) {
        try {
          const data = await controller.layers.getFeatures(layer.id);
          if (!data) continue;
          const hits = intersectingKeys(data.features, area);
          const current = store.getState().selection[layer.id] ?? [];
          store.getState().setSelection(layer.id, applySelection(current, hits, mode));
        } catch (error) {
          toast.error(t('toasts.selectFailed', { layer: layer.title }), { description: errorMessage(error) });
        }
      }
    },
    [layers, isSelectable, store, mode, controller, t],
  );

  const tool = useSelectTool(instance.id, config.pointTolerance, (area) => void selectArea(area));

  // Resolve the selected keys into features for the highlight and the actions.
  useEffect(() => {
    let cancelled = false;
    const load = async (): Promise<void> => {
      const entries = await Promise.all(
        Object.entries(selection).map(async ([layerId, keys]) => {
          const data = await controller.layers.getFeatures(layerId).catch(() => null);
          return [layerId, data ? selectedFeatures(data.features, keys) : []] as const;
        }),
      );
      if (cancelled) return;
      const next = Object.fromEntries(entries);
      setSelectedByLayer(next);
      overlay.show(Object.values(next).flat());
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [selection, controller, overlay]);

  useEffect(() => {
    if (!panelOpen && config.clearOnClose) store.getState().clearSelection();
  }, [panelOpen, config.clearOnClose, store]);

  const zoomTo = (features: readonly Feature[]): void => {
    const box = features.length > 0 ? boundsOf({ type: 'FeatureCollection', features: [...features] }) : null;
    if (box)
      fitMapToBounds(controller.map, box, {
        pointZoom: config.pointZoom,
        maxZoom: Math.max(config.pointZoom, 17),
      });
  };

  const allSelected = Object.values(selectedByLayer).flat();
  const total = Object.values(selection).reduce((sum, keys) => sum + keys.length, 0);

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <ToggleGroup
          type="single"
          variant="outline"
          className="w-full"
          aria-label={t('toolLabel')}
          value={tool.activeTool ?? ''}
          onValueChange={(value) => (value ? tool.toggleTool(value as SelectTool) : tool.stop())}
        >
          {config.tools.map((name) => {
            const { labelKey, icon: Icon } = TOOLS[name];
            const label = t(labelKey);
            return (
              <ToggleGroupItem
                key={name}
                value={name}
                className="flex-1 flex-col gap-0.5 py-1.5 text-[0.7rem] h-auto"
                aria-label={label}
              >
                <Icon className="size-4" aria-hidden="true" />
                {label}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">{t('modeLabel')}</span>
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            aria-label={t('modes.label')}
            value={mode}
            onValueChange={(value) => value && setMode(value as SelectionMode)}
          >
            {MODES.map(({ mode: value, labelKey, icon: Icon }) => (
              <ToggleGroupItem
                key={value}
                value={value}
                aria-label={t(labelKey)}
                title={t(labelKey)}
                className="px-2.5"
              >
                <Icon className="size-4" aria-hidden="true" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <p className="ml-auto text-xs text-muted-foreground" aria-live="polite">
            {tool.activeTool ? t('hint.draw') : t('hint.pickTool')}
          </p>
        </div>
      </div>

      <section aria-labelledby={`${instance.id}-layers`} className="space-y-1.5">
        <div className="flex items-center gap-2">
          <h3
            id={`${instance.id}-layers`}
            className="mr-auto text-xs font-semibold tracking-wide text-muted-foreground uppercase"
          >
            {t('layers')}
          </h3>
          <Badge variant={total > 0 ? 'default' : 'secondary'} className="tabular-nums">
            {t('selectedCount', { count: total, formatted: total.toLocaleString(locale) })}
          </Badge>
        </div>
        {layers.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            {t('noLayers')}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {layers.map((layer) => {
              const count = selection[layer.id]?.length ?? 0;
              const features = selectedByLayer[layer.id] ?? [];
              const hidden = config.visibleLayersOnly && visibility[layer.id]?.visible !== true;
              const checkboxId = `${instance.id}-layer-${layer.id}`;
              return (
                <li
                  key={layer.id}
                  className={cn('flex items-center gap-2 px-2.5 py-2', hidden && 'opacity-60')}
                >
                  <Checkbox
                    id={checkboxId}
                    checked={!disabledIds.has(layer.id)}
                    onCheckedChange={(checked) =>
                      setDisabledIds((current) => {
                        const next = new Set(current);
                        if (checked === true) next.delete(layer.id);
                        else next.add(layer.id);
                        return next;
                      })
                    }
                  />
                  <Label htmlFor={checkboxId} className="min-w-0 flex-1 truncate text-sm font-normal">
                    {layer.title}
                    {hidden && <span className="text-xs text-muted-foreground"> {t('hidden')}</span>}
                  </Label>
                  <span
                    className={cn(
                      'min-w-6 text-right text-xs tabular-nums',
                      count > 0 ? 'font-semibold text-primary' : 'text-muted-foreground',
                    )}
                  >
                    {count.toLocaleString(locale)}
                  </span>
                  <div className="flex">
                    <IconAction
                      label={t('layerActions.zoom', { layer: layer.title })}
                      disabled={count === 0}
                      onClick={() => zoomTo(features)}
                    >
                      <FocusIcon />
                    </IconAction>
                    <IconAction
                      label={t('layerActions.exportCsv', { layer: layer.title })}
                      disabled={count === 0}
                      onClick={() => exportFeaturesCsv(features, undefined, `${layer.id}-selection.csv`)}
                    >
                      <DownloadIcon />
                    </IconAction>
                    <IconAction
                      label={t('layerActions.exportGeoJson', { layer: layer.title })}
                      disabled={count === 0}
                      onClick={() =>
                        downloadGeoJson(
                          { type: 'FeatureCollection', features },
                          `${layer.id}-selection.geojson`,
                        )
                      }
                    >
                      <FileJsonIcon />
                    </IconAction>
                    <IconAction
                      label={t('layerActions.clear', { layer: layer.title })}
                      disabled={count === 0}
                      onClick={() => store.getState().clearSelection(layer.id)}
                    >
                      <EraserIcon />
                    </IconAction>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <div className="flex gap-2">
        <Button
          variant="outline"
          size="sm"
          className="flex-1"
          disabled={total === 0}
          onClick={() => zoomTo(allSelected)}
        >
          <FocusIcon /> {t('zoomToSelection')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          className="flex-1"
          disabled={total === 0}
          onClick={() => store.getState().clearSelection()}
        >
          <EraserIcon /> {t('clearAll')}
        </Button>
      </div>
    </div>
  );
}

function IconAction({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Button
      variant="ghost"
      size="icon-xs"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </Button>
  );
}
