import type { Layer, SwipeOrientation, SwipeWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import {
  GripHorizontalIcon,
  GripVerticalIcon,
  SeparatorHorizontalIcon,
  SeparatorVerticalIcon,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { createPortal } from 'react-dom';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  useLayers,
  useMapController,
  useRuntimeLayerIds,
  useViewerContext,
  useViewerStore,
} from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { isLayerDrawn } from '@/core/store/viewer-store';
import type { WidgetProps } from '@/core/widgets/types';
import { cn } from '@/lib/utils';
import { positionFromKey, positionFromPointer, swipeClipPath } from './swipe-math';
import { SwipeOverlay } from './swipe-overlay';

/** Layers the user can swipe, top-most first. */
function useSwipeableLayers(config: SwipeWidgetConfig): Layer[] {
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  return useMemo(
    () =>
      [...layers]
        .reverse()
        .filter((layer) => layer.listed || runtimeIds.includes(layer.id))
        .filter((layer) => !config.layerIds || config.layerIds.includes(layer.id)),
    [layers, runtimeIds, config.layerIds],
  );
}

export default function SwipeWidget({ config, instance }: WidgetProps<SwipeWidgetConfig>) {
  const controller = useMapController();
  const { t } = useWidgetTranslation();
  const { store } = useViewerContext();
  const layers = useSwipeableLayers(config);
  const panelOpen = useViewerStore((state) => state.openPanelIds.includes(instance.id));
  const ids = { enabled: useId(), layers: useId() };

  const [enabled, setEnabled] = useState(config.activeOnOpen);
  const [swipedIds, setSwipedIds] = useState<string[]>(
    () => config.defaultLayerIds ?? layers.slice(0, 1).map((layer) => layer.id),
  );
  const [orientation, setOrientation] = useState<SwipeOrientation>(config.orientation);
  const [position, setPosition] = useState(config.position);
  const clipped = useRef<HTMLElement | null>(null);
  const overlay = useRef<SwipeOverlay | null>(null);
  const swipedRef = useRef(swipedIds);

  const available = useMemo(
    () => swipedIds.filter((id) => layers.some((layer) => layer.id === id)),
    [swipedIds, layers],
  );
  // Turning the widget off (switch or closing the panel) restores the map.
  const active = enabled && panelOpen && available.length > 0;

  useEffect(() => {
    swipedRef.current = available;
    overlay.current?.refresh();
  }, [available]);

  useEffect(() => {
    if (!active) return;
    const main = controller.map;
    const outer = document.createElement('div');
    outer.className = 'pointer-events-none absolute inset-0 z-[1]';
    outer.setAttribute('aria-hidden', 'true');
    const inner = document.createElement('div');
    inner.className = 'h-full w-full';
    outer.appendChild(inner);
    main.getContainer().appendChild(outer);

    const styleLayerIds = (): string[] =>
      swipedRef.current.flatMap((id) => controller.layers.getStyleLayerIds(id));
    const created = new SwipeOverlay({
      main,
      container: inner,
      getStyleLayerIds: styleLayerIds,
      // Any app layer, not only the swiped ones: a layer just taken out of the swipe is
      // restored on the main map with this. Groups count too (isLayerDrawn).
      isStyleLayerVisible: (styleLayerId) => {
        const state = store.getState();
        const layerId = Object.keys(state.layers).find((id) =>
          controller.layers.getStyleLayerIds(id).includes(styleLayerId),
        );
        return layerId !== undefined && isLayerDrawn(state, layerId);
      },
    });
    overlay.current = created;
    clipped.current = outer;
    // Layer visibility, opacity and reloads go through the store; mirror them in the overlay.
    const unsubscribe = store.subscribe((state, previous) => {
      if (state.layers !== previous.layers || state.layerConfigs !== previous.layerConfigs) created.refresh();
    });
    return () => {
      unsubscribe();
      created.destroy();
      outer.remove();
      overlay.current = null;
      clipped.current = null;
    };
  }, [active, controller, store]);

  useEffect(() => {
    if (active && clipped.current)
      clipped.current.style.clipPath = swipeClipPath(orientation, position, config.revealSide);
  }, [active, orientation, position, config.revealSide]);

  const toggleLayer = (layerId: string, checked: boolean): void => {
    setSwipedIds((current) =>
      checked ? [...current.filter((id) => id !== layerId), layerId] : current.filter((id) => id !== layerId),
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 rounded-xl border bg-muted/30 p-3">
        <Switch id={ids.enabled} checked={enabled} onCheckedChange={setEnabled} />
        <Label htmlFor={ids.enabled} className="flex-1 text-sm">
          {enabled ? t('switchOn') : t('switchOff')}
        </Label>
        {config.allowOrientationChange && (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            aria-label={t('orientation.label')}
            value={orientation}
            onValueChange={(value) => value && setOrientation(value as SwipeOrientation)}
          >
            <ToggleGroupItem
              value="vertical"
              aria-label={t('orientation.vertical')}
              title={t('orientation.vertical')}
              className="px-2.5"
            >
              <SeparatorVerticalIcon className="size-4" />
            </ToggleGroupItem>
            <ToggleGroupItem
              value="horizontal"
              aria-label={t('orientation.horizontal')}
              title={t('orientation.horizontal')}
              className="px-2.5"
            >
              <SeparatorHorizontalIcon className="size-4" />
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      </div>

      <fieldset className="space-y-1.5">
        <legend
          id={ids.layers}
          className="mb-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
        >
          {t('layersLegend')}
        </legend>
        {layers.length === 0 ? (
          <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
            {t('noLayers')}
          </p>
        ) : (
          <ul className="divide-y rounded-xl border">
            {layers.map((layer) => {
              const checkboxId = `${instance.id}-swipe-${layer.id}`;
              return (
                <li key={layer.id} className="flex items-center gap-2.5 px-3 py-2">
                  <Checkbox
                    id={checkboxId}
                    checked={swipedIds.includes(layer.id)}
                    onCheckedChange={(checked) => toggleLayer(layer.id, checked === true)}
                  />
                  <Label htmlFor={checkboxId} className="min-w-0 flex-1 truncate text-sm font-normal">
                    {layer.title}
                  </Label>
                </li>
              );
            })}
          </ul>
        )}
      </fieldset>

      <p className="text-xs text-muted-foreground" aria-live="polite">
        {active
          ? t(
              orientation === 'vertical'
                ? config.revealSide === 'start'
                  ? 'hint.activeLeft'
                  : 'hint.activeRight'
                : config.revealSide === 'start'
                  ? 'hint.activeAbove'
                  : 'hint.activeBelow',
            )
          : enabled
            ? t('hint.chooseLayer')
            : t('hint.turnOn')}
      </p>

      {active &&
        createPortal(
          <SwipeDivider orientation={orientation} position={position} onChange={setPosition} />,
          controller.map.getContainer(),
        )}
    </div>
  );
}

function SwipeDivider({
  orientation,
  position,
  onChange,
}: {
  orientation: SwipeOrientation;
  position: number;
  onChange: (position: number) => void;
}) {
  const { t } = useWidgetTranslation();
  const vertical = orientation === 'vertical';
  const dragging = useRef<number | null>(null);

  const move = (event: PointerEvent<HTMLDivElement>): void => {
    if (dragging.current !== event.pointerId) return;
    const container = event.currentTarget.parentElement;
    if (!container) return;
    const box = container.getBoundingClientRect();
    onChange(positionFromPointer(orientation, { x: event.clientX, y: event.clientY }, box));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = positionFromKey(position, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    onChange(next);
  };

  const Grip = vertical ? GripVerticalIcon : GripHorizontalIcon;
  return (
    <div
      role="separator"
      aria-label={t('divider')}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(position * 100)}
      tabIndex={0}
      onKeyDown={onKeyDown}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        dragging.current = event.pointerId;
      }}
      onPointerMove={move}
      onPointerUp={() => {
        dragging.current = null;
      }}
      onPointerCancel={() => {
        dragging.current = null;
      }}
      // Only the position is dynamic; it cannot be expressed with static classes.
      style={vertical ? { left: `${position * 100}%` } : { top: `${position * 100}%` }}
      className={cn(
        'group absolute z-[2] flex touch-none items-center justify-center focus-visible:outline-none',
        vertical
          ? 'inset-y-0 w-6 -translate-x-1/2 cursor-ew-resize'
          : 'inset-x-0 h-6 -translate-y-1/2 cursor-ns-resize',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'absolute bg-background shadow-md ring-1 ring-border',
          vertical ? 'inset-y-0 left-1/2 w-1 -translate-x-1/2' : 'inset-x-0 top-1/2 h-1 -translate-y-1/2',
        )}
      />
      <span
        aria-hidden="true"
        className="relative flex size-8 items-center justify-center rounded-full border bg-background text-foreground shadow-md transition-transform group-hover:scale-110 group-focus-visible:ring-2 group-focus-visible:ring-ring"
      >
        <Grip className="size-4" />
      </span>
    </div>
  );
}
