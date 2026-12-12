import type { LayerListWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { ChevronRightIcon, LoaderCircleIcon, Trash2Icon, TriangleAlertIcon } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { LayerLegend } from '@/components/layer-legend';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  useAppConfig,
  useLayers,
  useMapController,
  useRuntimeLayerIds,
  useViewerStore,
} from '@/core/context';
import { useCoreTranslation, useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { cn } from '@/lib/utils';
import { buildLayerTree, layerIdsOf, type LayerTreeNode } from './layer-tree';

export default function LayerListWidget({ config }: WidgetProps<LayerListWidgetConfig>) {
  const { layerGroups } = useAppConfig();
  const layers = useLayers();
  const { t } = useWidgetTranslation();
  const tree = useMemo(() => buildLayerTree(layers, layerGroups), [layers, layerGroups]);

  if (tree.length === 0) return <p className="text-sm text-muted-foreground">{t('empty')}</p>;
  return (
    <ul className="space-y-1">
      {tree.map((node) => (
        <TreeNode key={nodeKey(node)} node={node} config={config} />
      ))}
    </ul>
  );
}

function nodeKey(node: LayerTreeNode): string {
  return node.kind === 'layer' ? `layer:${node.layer.id}` : `group:${node.group.id}`;
}

function TreeNode({ node, config }: { node: LayerTreeNode; config: LayerListWidgetConfig }) {
  return node.kind === 'layer' ? (
    <LayerItem node={node} config={config} />
  ) : (
    <GroupItem node={node} config={config} />
  );
}

function GroupItem({
  node,
  config,
}: {
  node: Extract<LayerTreeNode, { kind: 'group' }>;
  config: LayerListWidgetConfig;
}) {
  const { t } = useWidgetTranslation();
  const [open, setOpen] = useState(node.group.expanded);
  const layerIds = useMemo(() => layerIdsOf(node), [node]);
  const visibleCount = useViewerStore((state) => layerIds.filter((id) => state.layers[id]?.visible).length);
  const setVisibility = useViewerStore((state) => state.setLayerVisibility);
  const checkboxId = useId();
  const checked = visibleCount === 0 ? false : visibleCount === layerIds.length ? true : 'indeterminate';

  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center gap-1">
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-6"
              aria-label={open ? t('group.collapse') : t('group.expand')}
            >
              <ChevronRightIcon className={cn('transition-transform', open && 'rotate-90')} />
            </Button>
          </CollapsibleTrigger>
          <Checkbox
            id={checkboxId}
            checked={checked}
            onCheckedChange={(value) => layerIds.forEach((id) => setVisibility(id, value === true))}
          />
          <Label htmlFor={checkboxId} className="flex-1 cursor-pointer py-1 font-medium">
            {node.group.title}
          </Label>
        </div>
        <CollapsibleContent>
          <ul className="ml-4 space-y-1 border-l pl-2">
            {node.children.map((child) => (
              <TreeNode key={nodeKey(child)} node={child} config={config} />
            ))}
          </ul>
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}

function LayerItem({
  node,
  config,
}: {
  node: Extract<LayerTreeNode, { kind: 'layer' }>;
  config: LayerListWidgetConfig;
}) {
  const { layer } = node;
  const { t } = useWidgetTranslation();
  const state = useViewerStore((viewer) => viewer.layers[layer.id]);
  const setVisibility = useViewerStore((viewer) => viewer.setLayerVisibility);
  const setOpacity = useViewerStore((viewer) => viewer.setLayerOpacity);
  const [open, setOpen] = useState(false);
  const checkboxId = useId();
  const removable = useRuntimeLayerIds().includes(layer.id);
  const hasLegend = config.showLegend && (layer.legend?.items.length ?? 0) > 0;
  const hasDetails = hasLegend || config.showOpacity;

  return (
    <li>
      <Collapsible open={open} onOpenChange={setOpen}>
        <div className="flex items-center gap-1">
          {hasDetails ? (
            <CollapsibleTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="size-6"
                aria-label={open ? t('layer.hideDetails') : t('layer.showDetails')}
              >
                <ChevronRightIcon className={cn('transition-transform', open && 'rotate-90')} />
              </Button>
            </CollapsibleTrigger>
          ) : (
            <span className="size-6" />
          )}
          <Checkbox
            id={checkboxId}
            checked={state?.visible ?? false}
            onCheckedChange={(value) => setVisibility(layer.id, value === true)}
          />
          <Label htmlFor={checkboxId} className="flex-1 cursor-pointer py-1 font-normal">
            {layer.title}
          </Label>
          <LayerStatusIndicator status={state?.status} error={state?.error} />
          {removable && <RemoveLayerButton layerId={layer.id} title={layer.title} />}
        </div>
        {hasDetails && (
          <CollapsibleContent className="space-y-3 py-2 pl-14 pr-1">
            {config.showOpacity && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {t('layer.opacity', { percent: Math.round((state?.opacity ?? 1) * 100) })}
                </p>
                <Slider
                  aria-label={t('layer.opacityLabel', { title: layer.title })}
                  min={0}
                  max={100}
                  step={5}
                  value={[Math.round((state?.opacity ?? 1) * 100)]}
                  onValueChange={([value]) => setOpacity(layer.id, (value ?? 100) / 100)}
                />
              </div>
            )}
            {hasLegend && layer.legend && <LayerLegend legend={layer.legend} />}
          </CollapsibleContent>
        )}
      </Collapsible>
    </li>
  );
}

/** Removes a layer that was added at runtime (config layers cannot be removed). */
function RemoveLayerButton({ layerId, title }: { layerId: string; title: string }) {
  const controller = useMapController();
  const { t } = useWidgetTranslation();
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="size-6 text-muted-foreground hover:text-destructive"
          aria-label={t('layer.remove', { title })}
          onClick={() => controller.layers.removeLayer(layerId)}
        >
          <Trash2Icon className="size-3.5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side="left">{t('layer.removeTooltip')}</TooltipContent>
    </Tooltip>
  );
}

function LayerStatusIndicator({ status, error }: { status?: string; error?: string }) {
  const { t } = useCoreTranslation();
  if (status === 'loading') {
    return (
      <LoaderCircleIcon
        className="size-4 animate-spin text-muted-foreground"
        aria-label={t('layerStatus.loading')}
      />
    );
  }
  if (status === 'error') {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          <TriangleAlertIcon
            className="size-4 text-destructive"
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
