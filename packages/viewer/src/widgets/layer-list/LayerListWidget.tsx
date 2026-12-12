import type { Layer, LayerListWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import {
  ChevronRightIcon,
  EllipsisVerticalIcon,
  LoaderCircleIcon,
  Trash2Icon,
  TriangleAlertIcon,
  ZoomInIcon,
} from 'lucide-react';
import { createContext, useContext, useId, useMemo, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { LegendItems, useLayerLegendItems, useServiceLegend } from '@/components/layer-symbology';
import { LegendSwatch } from '@/components/legend-swatch';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  useLayers,
  useMap,
  useMapController,
  useRuntimeLayerIds,
  useViewerContext,
  useViewerStore,
} from '@/core/context';
import { useCoreTranslation, useWidgetTranslation } from '@/core/i18n';
import { canZoomToLayer, layerExtent, unionBoxes } from '@/core/layers/layer-extent';
import {
  buildSublayerTree,
  isGroupSublayer,
  leafSublayerIds,
  toggleSublayer,
  type SublayerInfo,
  type SublayerNode,
} from '@/core/layers/sublayers';
import { groupAncestry, type SublayerState, type ViewerState } from '@/core/store/viewer-store';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage } from '@/lib/async';
import { fitMapToBounds, type BoundingBox } from '@/lib/geometry';
import { isInScaleRange, isInZoomRange } from '@/lib/scale';
import { useMapZoom } from '@/lib/use-map-zoom';
import { cn } from '@/lib/utils';
import { buildLayerTree, layerIdsOf, type LayerTreeNode } from './layer-tree';

interface ListContextValue {
  config: LayerListWidgetConfig;
  zoom: number;
}

const ListContext = createContext<ListContextValue | null>(null);

function useListContext(): ListContextValue {
  const value = useContext(ListContext);
  if (!value) throw new Error('Layer list rows must be rendered inside the layer list');
  return value;
}

export default function LayerListWidget({ config }: WidgetProps<LayerListWidgetConfig>) {
  const layerGroups = useViewerStore((state) => state.layerGroups);
  const layers = useLayers();
  const { t } = useWidgetTranslation();
  const zoom = useMapZoom();
  const tree = useMemo(() => buildLayerTree(layers, layerGroups), [layers, layerGroups]);
  const context = useMemo(() => ({ config, zoom }), [config, zoom]);

  if (tree.length === 0) return <p className="text-sm text-muted-foreground">{t('empty')}</p>;
  return (
    <ListContext.Provider value={context}>
      <ul className="space-y-0.5">
        {tree.map((node) => (
          <TreeNode key={nodeKey(node)} node={node} />
        ))}
      </ul>
    </ListContext.Provider>
  );
}

function nodeKey(node: LayerTreeNode): string {
  return node.kind === 'layer' ? `layer:${node.layer.id}` : `group:${node.group.id}`;
}

function TreeNode({ node }: { node: LayerTreeNode }) {
  return node.kind === 'layer' ? <LayerItem layer={node.layer} /> : <GroupItem node={node} />;
}

/** Shows the given layer and every group above it, so turning something on makes it drawn. */
function showLayerWithAncestors(state: ViewerState, layer: Layer): void {
  if (!state.layers[layer.id]?.visible) state.setLayerVisibility(layer.id, true);
  for (const groupId of groupAncestry(state.layerGroups, layer.groupId))
    state.setGroupVisibility(groupId, true);
}

/** Moves the map to an extent computed on demand, telling the user when there is none. */
function useZoomTo(): (title: string, compute: () => Promise<BoundingBox | null>) => void {
  const map = useMap();
  const { t } = useWidgetTranslation();
  return (title, compute) => {
    compute().then(
      (box) => {
        if (box) fitMapToBounds(map, box);
        else toast.info(t('layer.noExtent', { title }));
      },
      (error: unknown) => toast.error(t('layer.extentFailed', { title, message: errorMessage(error) })),
    );
  };
}

interface NodeRowProps {
  title: string;
  checked: boolean | 'indeterminate';
  onCheckedChange: (checked: boolean) => void;
  /** Children, legend or details shown when the row is expanded. */
  content?: ReactNode;
  defaultOpen?: boolean;
  /** The node is not drawn at the current map scale. */
  outOfScale?: boolean;
  strong?: boolean;
  /** Small symbol shown before the title. */
  swatch?: ReactNode;
  /** Status, actions... at the end of the row. */
  trailing?: ReactNode;
}

/** One row of the tree: expander, checkbox, symbol, title and actions, with its expandable content. */
function NodeRow({
  title,
  checked,
  onCheckedChange,
  content,
  defaultOpen = false,
  outOfScale = false,
  strong = false,
  swatch,
  trailing,
}: NodeRowProps) {
  const { t } = useWidgetTranslation();
  const [open, setOpen] = useState(defaultOpen);
  const checkboxId = useId();
  const label = (
    <Label
      htmlFor={checkboxId}
      className={cn(
        'min-w-0 flex-1 cursor-pointer py-1 break-words',
        strong ? 'font-medium' : 'font-normal',
        outOfScale && 'text-muted-foreground/70',
      )}
    >
      {title}
    </Label>
  );

  return (
    <li>
      <Collapsible open={open && Boolean(content)} onOpenChange={setOpen}>
        <div className="flex items-center gap-1">
          {content ? (
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-6 shrink-0"
                aria-label={open ? t('node.collapse', { title }) : t('node.expand', { title })}
              >
                <ChevronRightIcon className={cn('transition-transform', open && 'rotate-90')} />
              </Button>
            </CollapsibleTrigger>
          ) : (
            <span className="size-6 shrink-0" />
          )}
          <Checkbox
            id={checkboxId}
            checked={checked}
            onCheckedChange={(value) => onCheckedChange(value === true)}
          />
          {swatch && (
            <span className={cn('flex shrink-0 items-center', outOfScale && 'opacity-50')}>{swatch}</span>
          )}
          {outOfScale ? (
            <Tooltip>
              <TooltipTrigger asChild>{label}</TooltipTrigger>
              <TooltipContent side="bottom">{t('outOfScale')}</TooltipContent>
            </Tooltip>
          ) : (
            label
          )}
          {trailing}
        </div>
        {content && <CollapsibleContent className="pl-6">{content}</CollapsibleContent>}
      </Collapsible>
    </li>
  );
}

function ActionsMenu({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useWidgetTranslation();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 shrink-0 text-muted-foreground"
          aria-label={t('layer.actions', { title })}
        >
          <EllipsisVerticalIcon className="size-3.5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

function ZoomToItem({ onSelect }: { onSelect: () => void }) {
  const { t } = useWidgetTranslation();
  return (
    <DropdownMenuItem onSelect={onSelect}>
      <ZoomInIcon /> {t('layer.zoomTo')}
    </DropdownMenuItem>
  );
}

function GroupItem({ node }: { node: Extract<LayerTreeNode, { kind: 'group' }> }) {
  const { group } = node;
  const visible = useViewerStore((state) => state.groupVisibility[group.id] !== false);
  const setGroupVisibility = useViewerStore((state) => state.setGroupVisibility);
  const controller = useMapController();
  const { store } = useViewerContext();
  const zoomTo = useZoomTo();
  const layerIds = useMemo(() => layerIdsOf(node), [node]);

  const zoomToGroup = (): void =>
    zoomTo(group.title, async () => {
      const state = store.getState();
      const layers = state.layerConfigs.filter(
        (layer) => layerIds.includes(layer.id) && canZoomToLayer(layer),
      );
      const boxes = await Promise.allSettled(
        layers.map((layer) =>
          layerExtent(layer, {
            ...(state.sublayers[layer.id] ? { sublayers: state.sublayers[layer.id]!.infos } : {}),
            getFeatures: () => controller.layers.getFeatures(layer.id),
          }),
        ),
      );
      return unionBoxes(boxes.map((box) => (box.status === 'fulfilled' ? box.value : null)));
    });

  return (
    <NodeRow
      title={group.title}
      strong
      defaultOpen={group.expanded}
      checked={visible}
      onCheckedChange={(checked) => setGroupVisibility(group.id, checked)}
      trailing={
        <ActionsMenu title={group.title}>
          <ZoomToItem onSelect={zoomToGroup} />
        </ActionsMenu>
      }
      content={
        <ul className="space-y-0.5">
          {node.children.map((child) => (
            <TreeNode key={nodeKey(child)} node={child} />
          ))}
        </ul>
      }
    />
  );
}

function OpacitySlider({ layer }: { layer: Layer }) {
  const { t } = useWidgetTranslation();
  const opacity = useViewerStore((state) => state.layers[layer.id]?.opacity ?? 1);
  const setOpacity = useViewerStore((state) => state.setLayerOpacity);
  return (
    <div className="space-y-1 py-1 pr-1 pl-7">
      <p className="text-xs text-muted-foreground">
        {t('layer.opacity', { percent: Math.round(opacity * 100) })}
      </p>
      <Slider
        aria-label={t('layer.opacityLabel', { title: layer.title })}
        min={0}
        max={100}
        step={5}
        value={[Math.round(opacity * 100)]}
        onValueChange={([value]) => setOpacity(layer.id, (value ?? 100) / 100)}
      />
    </div>
  );
}

function LayerItem({ layer }: { layer: Layer }) {
  const { config, zoom } = useListContext();
  const { t } = useWidgetTranslation();
  const state = useViewerStore((viewer) => viewer.layers[layer.id]);
  const sublayers = useViewerStore((viewer) => viewer.sublayers[layer.id]);
  const setVisibility = useViewerStore((viewer) => viewer.setLayerVisibility);
  const controller = useMapController();
  const zoomTo = useZoomTo();
  const removable = useRuntimeLayerIds().includes(layer.id);
  const serviceLegend = useServiceLegend(layer);
  const items = useLayerLegendItems(layer);

  const isMapService = layer.source.type === 'arcgis-map-image';
  const showTree = layer.source.type === 'arcgis-map-image' && layer.source.showSublayers && sublayers;
  // Map services show their legend per sub-layer; the config legend is only a fallback.
  const legendItems = isMapService
    ? !sublayers || serviceLegend?.status === 'error'
      ? (layer.legend?.items ?? [])
      : []
    : items;
  const inlineSwatch = config.showLegend && legendItems.length === 1 ? legendItems[0] : undefined;
  const blockLegend = config.showLegend && legendItems.length > 1;
  const outOfScale =
    !isInZoomRange(zoom, layer) || (sublayers !== undefined && !anyLeafInScale(sublayers.infos, zoom));

  const content =
    config.showOpacity || blockLegend || showTree ? (
      <div className="space-y-1 pb-1">
        {config.showOpacity && <OpacitySlider layer={layer} />}
        {blockLegend && (
          <div className="py-1 pl-7">
            <LegendItems items={legendItems} />
          </div>
        )}
        {showTree && <SublayerTree layer={layer} sublayers={sublayers} />}
      </div>
    ) : undefined;

  return (
    <NodeRow
      title={layer.title}
      checked={state?.visible ?? false}
      onCheckedChange={(checked) => setVisibility(layer.id, checked)}
      outOfScale={outOfScale}
      swatch={inlineSwatch ? <LegendSwatch symbol={inlineSwatch.symbol} size={16} /> : undefined}
      content={content}
      trailing={
        <>
          <LayerStatusIndicator status={state?.status} error={state?.error} />
          {(canZoomToLayer(layer) || removable) && (
            <ActionsMenu title={layer.title}>
              {canZoomToLayer(layer) && (
                <ZoomToItem
                  onSelect={() =>
                    zoomTo(layer.title, () =>
                      layerExtent(layer, {
                        ...(sublayers ? { sublayers: sublayers.infos } : {}),
                        getFeatures: () => controller.layers.getFeatures(layer.id),
                      }),
                    )
                  }
                />
              )}
              {removable && (
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onSelect={() => controller.layers.removeLayer(layer.id)}
                >
                  <Trash2Icon /> {t('layer.removeTooltip')}
                </DropdownMenuItem>
              )}
            </ActionsMenu>
          )}
        </>
      }
    />
  );
}

function anyLeafInScale(infos: readonly SublayerInfo[], zoom: number): boolean {
  return infos.length === 0 || infos.some((info) => !isGroupSublayer(info) && isInScaleRange(zoom, info));
}

function SublayerTree({ layer, sublayers }: { layer: Layer; sublayers: SublayerState }) {
  const tree = useMemo(() => buildSublayerTree(sublayers.infos), [sublayers.infos]);
  return (
    <ul className="space-y-0.5">
      {tree.map((node) => (
        <SublayerItem key={node.info.id} layer={layer} node={node} sublayers={sublayers} />
      ))}
    </ul>
  );
}

function SublayerItem({
  layer,
  node,
  sublayers,
}: {
  layer: Layer;
  node: SublayerNode;
  sublayers: SublayerState;
}) {
  const { config, zoom } = useListContext();
  const { info } = node;
  const { store } = useViewerContext();
  const zoomTo = useZoomTo();
  const serviceLegend = useServiceLegend(layer);
  const isGroup = isGroupSublayer(info);
  const visible = sublayers.visible.includes(info.id);

  const leaves = useMemo(() => leafSublayerIds(sublayers.infos, info.id), [sublayers.infos, info.id]);
  const someLeavesOff = isGroup && leaves.some((leaf) => !sublayers.visible.includes(leaf));
  const checked = !visible ? false : someLeavesOff ? 'indeterminate' : true;
  const outOfScale =
    !isInScaleRange(zoom, info) ||
    (isGroup &&
      !leaves.some((leaf) => {
        const leafInfo = sublayers.infos.find((candidate) => candidate.id === leaf);
        return leafInfo !== undefined && isInScaleRange(zoom, leafInfo);
      }));

  const items =
    config.showLegend && !isGroup && serviceLegend?.status === 'ready'
      ? (serviceLegend.value.get(info.id) ?? [])
      : [];
  const inlineSwatch = items.length === 1 ? items[0] : undefined;

  const onCheckedChange = (on: boolean): void => {
    const state = store.getState();
    state.setVisibleSublayers(layer.id, toggleSublayer(sublayers.infos, sublayers.visible, info.id, on));
    if (on) showLayerWithAncestors(state, layer);
  };

  const content = isGroup ? (
    <ul className="space-y-0.5">
      {node.children.map((child) => (
        <SublayerItem key={child.info.id} layer={layer} node={child} sublayers={sublayers} />
      ))}
    </ul>
  ) : items.length > 1 ? (
    <div className="py-1 pl-7">
      <LegendItems items={items} />
    </div>
  ) : undefined;

  return (
    <NodeRow
      title={info.name}
      checked={checked}
      onCheckedChange={onCheckedChange}
      outOfScale={outOfScale}
      swatch={inlineSwatch ? <LegendSwatch symbol={inlineSwatch.symbol} size={16} /> : undefined}
      content={content}
      trailing={
        info.type !== 'Raster Layer' && (
          <ActionsMenu title={info.name}>
            <ZoomToItem
              onSelect={() =>
                zoomTo(info.name, () =>
                  layerExtent(layer, { sublayerId: info.id, sublayers: sublayers.infos }),
                )
              }
            />
          </ActionsMenu>
        )
      }
    />
  );
}

function LayerStatusIndicator({ status, error }: { status?: string; error?: string }) {
  const { t } = useCoreTranslation();
  if (status === 'loading') {
    return (
      <LoaderCircleIcon
        className="size-4 shrink-0 animate-spin text-muted-foreground"
        aria-label={t('layerStatus.loading')}
      />
    );
  }
  if (status === 'error') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <TriangleAlertIcon
            className="size-4 shrink-0 text-destructive"
            aria-label={error ?? t('layerStatus.error')}
          />
        </TooltipTrigger>
        <TooltipContent side="left" className="max-w-64">
          {error ?? t('layerStatus.loadFailed')}
        </TooltipContent>
      </Tooltip>
    );
  }
  return null;
}
