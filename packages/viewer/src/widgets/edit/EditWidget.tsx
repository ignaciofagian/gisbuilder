import type { EditWidgetConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import type { MapMouseEvent } from 'maplibre-gl';
import {
  DownloadIcon,
  LoaderCircleIcon,
  LockIcon,
  MousePointerClickIcon,
  PencilLineIcon,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { LegendSwatch } from '@/components/legend-swatch';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useLayers, useMapController, useRuntimeLayerIds, useViewerContext } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { resolveDrawColors } from '@/lib/draw';
import { cn } from '@/lib/utils';
import { EditSession, type EditSessionState } from './edit-session';
import { EDITABLE_SOURCE_TYPES, type EditTarget } from './edit-targets';
import { describeError, EditError } from './errors';
import { FeatureEditor, type EditingFeature } from './FeatureEditor';
import type { FeatureTemplate } from './templates';
import { useEditTarget } from './use-edit-target';

const CLICK_TOLERANCE_PX = 5;

/** Vector layers offered for editing, top-most first. */
function useEditableLayers(config: EditWidgetConfig): Layer[] {
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  return useMemo(() => {
    const configured = config.layers ? new Set(config.layers.map((entry) => entry.layerId)) : null;
    return [...layers].reverse().filter((layer) => {
      if (!EDITABLE_SOURCE_TYPES.includes(layer.source.type)) return false;
      if (runtimeIds.includes(layer.id)) return config.includeRuntimeLayers;
      return configured ? configured.has(layer.id) : layer.listed;
    });
  }, [layers, runtimeIds, config.layers, config.includeRuntimeLayers]);
}

export default function EditWidget({ config, instance }: WidgetProps<EditWidgetConfig>) {
  const controller = useMapController();
  const { store } = useViewerContext();
  const { t } = useWidgetTranslation();
  const layers = useEditableLayers(config);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const layer = layers.find((candidate) => candidate.id === chosenId) ?? layers[0];
  const layerConfig = config.layers?.find((entry) => entry.layerId === layer?.id);
  const targetState = useEditTarget(layer, layerConfig);
  const target =
    targetState.status === 'ready' && targetState.target.layer.id === layer?.id ? targetState.target : null;
  const editable = target !== null && target.readOnlyReason === undefined;

  const [sketch, setSketch] = useState<EditSessionState>({
    hasSketch: false,
    drawing: false,
    canUndo: false,
  });
  // Created once per widget instance; it only touches the map between connect and disconnect.
  const [session] = useState(
    () =>
      new EditSession({
        map: controller.map,
        id: instance.id,
        colors: resolveDrawColors(),
        snapping: config.snapping,
        onStateChange: setSketch,
      }),
  );
  const [editing, setEditing] = useState<EditingFeature | null>(null);
  const [panelOpen, setPanelOpen] = useState(() => store.getState().openPanelIds.includes(instance.id));
  const layerSelectId = useId();

  useEffect(() => {
    session.connect();
    return () => session.disconnect();
  }, [session]);

  const stopEditing = useCallback(() => {
    session.clear();
    setEditing(null);
  }, [session]);

  // Track whether the panel showing the widget is open; editing stops when it closes.
  useEffect(
    () =>
      store.subscribe((state) => {
        const open = state.openPanelIds.includes(instance.id);
        setPanelOpen(open);
        if (!open || (state.activeMapToolId !== null && state.activeMapToolId !== instance.id)) stopEditing();
      }),
    [store, instance.id, stopEditing],
  );

  // Own map clicks (no identify popups) while an editable layer is shown.
  const active = panelOpen && editable;
  useEffect(() => {
    if (!active) return;
    const { setActiveMapTool } = store.getState();
    setActiveMapTool(instance.id);
    return () => {
      if (store.getState().activeMapToolId === instance.id) setActiveMapTool(null);
    };
  }, [active, store, instance.id]);

  // Clicking a feature of the layer opens it for editing.
  useEffect(() => {
    if (!active || !target || editing || !(target.permissions.update || target.permissions.delete)) return;
    const { map } = controller;
    const onClick = (event: MapMouseEvent): void => {
      const styleLayers = controller.layers
        .getStyleLayerIds(target.layer.id)
        .filter((id) => map.getLayer(id));
      if (styleLayers.length === 0) return;
      const { x, y } = event.point;
      const hits = map.queryRenderedFeatures(
        [
          [x - CLICK_TOLERANCE_PX, y - CLICK_TOLERANCE_PX],
          [x + CLICK_TOLERANCE_PX, y + CLICK_TOLERANCE_PX],
        ],
        { layers: styleLayers },
      );
      const key = hits.map((hit) => target.keyOf(hit)).find((candidate) => candidate !== undefined);
      if (key === undefined) return;
      void openFeature(target, key);
    };
    const openFeature = async (current: EditTarget, key: string | number): Promise<void> => {
      try {
        const feature: Feature = await current.load(key);
        if (!feature.geometry) throw new EditError('noGeometry', 'The feature has no geometry');
        session.edit(feature.geometry);
        setEditing({ kind: 'existing', key, attributes: feature.properties ?? {} });
      } catch (error) {
        toast.error(t('openError'), { description: describeError(error, t) });
      }
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
    };
  }, [active, target, editing, controller, session, t]);

  // A different layer cancels the current edit.
  useEffect(() => stopEditing, [layer?.id, stopEditing]);

  const startCreate = (template: FeatureTemplate): void => {
    session.create(template.mode);
    setEditing({ kind: 'new', template, attributes: template.attributes });
  };

  const exportData = (): void => {
    const data = target?.exportData?.();
    if (!data || !target) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/geo+json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${target.layer.id}.geojson`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  if (layers.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('noLayers')}</p>;
  }

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <Label htmlFor={layerSelectId}>{t('layer')}</Label>
        <Select
          value={layer?.id ?? ''}
          onValueChange={(value) => {
            stopEditing();
            setChosenId(value);
          }}
          disabled={editing !== null}
        >
          <SelectTrigger id={layerSelectId} className="w-full">
            <SelectValue placeholder={t('chooseLayer')} />
          </SelectTrigger>
          <SelectContent>
            {layers.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
                {candidate.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <LayerStatus state={targetState} target={target} />
      </div>

      {target && editable && !editing && (
        <>
          {target.permissions.create && target.templates.length > 0 && (
            <TemplatePicker templates={target.templates} onPick={startCreate} />
          )}
          {(target.permissions.update || target.permissions.delete) && (
            <p className="flex items-start gap-2 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground">
              <MousePointerClickIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {target.permissions.update
                ? t('clickToEdit', { title: target.layer.title })
                : t('clickToEditOrDelete', { title: target.layer.title })}
            </p>
          )}
          {target.exportData && (
            <Button variant="outline" size="sm" className="w-full" onClick={exportData}>
              <DownloadIcon /> {t('exportData')}
            </Button>
          )}
        </>
      )}

      {target && editing && (
        <FeatureEditor
          key={editing.kind === 'existing' ? `feature-${editing.key}` : `new-${editing.template.id}`}
          target={target}
          editing={editing}
          session={session}
          sketch={sketch}
          toolbarVisible={config.toolbarVisible}
          onDone={stopEditing}
        />
      )}
    </div>
  );
}

function LayerStatus({
  state,
  target,
}: {
  state: ReturnType<typeof useEditTarget>;
  target: EditTarget | null;
}) {
  const { t } = useWidgetTranslation();
  if (state.status === 'loading') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden="true" /> {t('status.checking')}
      </p>
    );
  }
  if (state.status === 'error') {
    return (
      <p role="alert" className="text-xs text-destructive">
        {describeError(state.error, t)}
      </p>
    );
  }
  if (!target) return null;
  if (target.readOnlyReason) {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-dashed p-3 text-xs text-muted-foreground">
        <LockIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-medium text-foreground">{t('status.notEditable')}</p>
          <p>{t(`readOnly.${target.readOnlyReason}`)}</p>
        </div>
      </div>
    );
  }
  const { permissions } = target;
  const badges = [
    permissions.create && t('permissions.create'),
    permissions.update && t('permissions.update'),
    permissions.delete && t('permissions.delete'),
  ].filter((value): value is string => Boolean(value));
  return (
    <div className="flex flex-wrap items-center gap-1.5 pt-1">
      {badges.map((badge) => (
        <Badge key={badge} variant="secondary" className="font-normal">
          {badge}
        </Badge>
      ))}
      {target.inMemory && <span className="text-xs text-muted-foreground">{t('status.inMemory')}</span>}
    </div>
  );
}

function TemplatePicker({
  templates,
  onPick,
}: {
  templates: readonly FeatureTemplate[];
  onPick: (template: FeatureTemplate) => void;
}) {
  const headingId = useId();
  const { t } = useWidgetTranslation();
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h3 id={headingId} className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
        {t('create')}
      </h3>
      <ul className="grid grid-cols-2 gap-1.5">
        {templates.map((template) => (
          <li key={template.id}>
            <button
              type="button"
              onClick={() => onPick(template)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg border bg-card px-2.5 py-2 text-left text-sm text-card-foreground transition-colors',
                'hover:border-primary/50 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              )}
            >
              {template.swatch ? (
                <LegendSwatch symbol={template.swatch} />
              ) : (
                <PencilLineIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              )}
              <span className="min-w-0 truncate">{template.label ?? t(`modes.${template.mode}`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
