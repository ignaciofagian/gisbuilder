import type { DashboardNode } from '@ignaciofagian/gisbuilder-config';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import {
  AppHeader,
  FloatingPanels,
  MapArea,
  PanelBody,
  WidgetLauncherBar,
  cascadeOffset,
  useIsNarrow,
  type PanelSize,
} from '../building-blocks';
import type { LayoutSlots, LayoutThemeProps } from '../types';
import { dashboardWidgetIds, resolveDashboardGrid } from './grid';

const GAP = 12;
const MIN_SIZE: PanelSize = { width: 260, height: 220 };

/**
 * Counterpart of the WAB Dashboard Theme: a header on top and a grid of cards
 * around the map, all visible at once. Each card shows one `panel` widget, or
 * several as tabs. Panel widgets left out of the grid open from the header as
 * floating windows over the map. On narrow screens the grid becomes a single
 * scrolling column, map first (the same elements reordered with CSS, so the
 * map is never recreated).
 */
export function DashboardLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels, appActions } = slots;
  const narrow = useIsNarrow();

  const grid = useMemo(
    () =>
      resolveDashboardGrid(
        layout.dashboard,
        widgets.panel.map((widget) => widget.instance.id),
      ),
    [layout.dashboard, widgets.panel],
  );
  const gridIds = useMemo(() => new Set(dashboardWidgetIds(grid)), [grid]);
  const floating = useMemo(
    () => widgets.panel.filter((widget) => !gridIds.has(widget.instance.id)),
    [widgets.panel, gridIds],
  );
  const floatingSlots = useMemo<LayoutSlots>(
    () => ({ ...slots, widgets: { ...widgets, panel: floating } }),
    [slots, widgets, floating],
  );
  const byId = useMemo(
    () => new Map(widgets.panel.map((widget) => [widget.instance.id, widget] as const)),
    [widgets.panel],
  );
  const size = useMemo<PanelSize>(() => ({ width: layout.panelWidth, height: 420 }), [layout.panelWidth]);

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {layout.header && (
        <AppHeader app={app} actions={appActions}>
          {floating.length > 0 && (
            <WidgetLauncherBar
              widgets={floating}
              panels={panels}
              orientation="horizontal"
              tone="header"
              className="min-w-0 shrink overflow-x-auto"
            />
          )}
        </AppHeader>
      )}
      <div
        className={cn(
          'flex min-h-0 flex-1 bg-muted p-1.5',
          narrow ? 'flex-col overflow-y-auto' : 'overflow-hidden',
        )}
      >
        <GridNode
          node={grid}
          slots={slots}
          byId={byId}
          narrow={narrow}
          renderMap={() => (
            <MapArea slots={slots}>
              <FloatingPanels
                slots={floatingSlots}
                size={size}
                minSize={MIN_SIZE}
                resizable
                minimize="icon"
                placement={(_widget, slot) => {
                  const offset = cascadeOffset(slot);
                  return {
                    right: GAP + offset,
                    top: GAP + offset,
                    maxWidth: `calc(100% - ${2 * GAP + offset}px)`,
                    maxHeight: `calc(100% - ${2 * GAP + offset}px)`,
                  };
                }}
              />
            </MapArea>
          )}
        />
      </div>
    </div>
  );
}

interface GridNodeProps {
  node: DashboardNode;
  slots: LayoutSlots;
  byId: ReadonlyMap<string, ResolvedWidget>;
  narrow: boolean;
  renderMap: () => React.ReactNode;
  /** Direction of the parent split, which decides what `size` means. */
  parent?: 'row' | 'column';
}

/** Flex sizing of a node inside its parent split. */
function sizeStyle(size: number | undefined, narrow: boolean): CSSProperties | undefined {
  if (narrow || size === undefined) return undefined;
  return { flexGrow: size, flexShrink: 1, flexBasis: 0 };
}

function containsMap(node: DashboardNode): boolean {
  if (node.type === 'map') return true;
  return node.type !== 'widgets' && node.children.some(containsMap);
}

/** Flex classes of a node: in the single column it spans the width, and the branch holding the map comes first. */
function flowClassName(node: DashboardNode, narrow: boolean): string | undefined {
  if (narrow) return cn('self-stretch', containsMap(node) && '-order-1');
  return node.size === undefined ? 'flex-1' : undefined;
}

function GridNode({ node, slots, byId, narrow, renderMap }: GridNodeProps) {
  const style = sizeStyle(node.size, narrow);
  const flow = flowClassName(node, narrow);

  if (node.type === 'map') {
    return (
      <div
        style={style}
        className={cn(
          'relative flex min-h-0 min-w-0 overflow-hidden rounded-md border bg-background p-0',
          narrow ? 'm-1.5 h-[60dvh] shrink-0' : 'm-1.5',
          flow,
        )}
      >
        {renderMap()}
      </div>
    );
  }

  if (node.type === 'widgets') {
    const cardWidgets = node.widgetIds.flatMap((id) => byId.get(id) ?? []);
    return (
      <WidgetCard
        widgets={cardWidgets}
        slots={slots}
        style={style}
        className={cn(narrow ? 'm-1.5 max-h-[70vh] min-h-56 shrink-0' : 'm-1.5 min-h-32 min-w-56', flow)}
      />
    );
  }

  return (
    <div
      style={style}
      className={cn(
        'flex min-h-0 min-w-0',
        narrow || node.type === 'column' ? 'flex-col' : 'flex-row',
        narrow && 'shrink-0',
        flow,
      )}
    >
      {node.children.map((child, index) => (
        <GridNode key={index} node={child} slots={slots} byId={byId} narrow={narrow} renderMap={renderMap} />
      ))}
    </div>
  );
}

interface WidgetCardProps {
  widgets: readonly ResolvedWidget[];
  slots: LayoutSlots;
  className?: string;
  style?: CSSProperties;
}

/**
 * A grid card: the widget title, or tabs when it holds several widgets. The
 * visible widget counts as an open panel, so widgets that work with map tools
 * while their panel is open (select, draw, swipe...) behave as in WAB.
 */
function WidgetCard({ widgets, slots, className, style }: WidgetCardProps) {
  const { panels, mapReady } = slots;
  const [activeId, setActiveId] = useState(widgets[0]?.instance.id ?? null);
  const active = widgets.find((widget) => widget.instance.id === activeId) ?? widgets[0];
  const activeWidgetId = active?.instance.id;
  const [mounted, setMounted] = useState<ReadonlySet<string>>(
    () => new Set(activeWidgetId ? [activeWidgetId] : []),
  );
  if (activeWidgetId && !mounted.has(activeWidgetId)) setMounted(new Set([...mounted, activeWidgetId]));

  const isOpen = activeWidgetId ? panels.isOpen(activeWidgetId) : true;
  useEffect(() => {
    if (activeWidgetId && !isOpen) panels.open(activeWidgetId);
  }, [activeWidgetId, isOpen, panels]);

  const select = (id: string): void => {
    if (activeWidgetId && activeWidgetId !== id) panels.close(activeWidgetId);
    setActiveId(id);
  };

  if (!active) return null;
  return (
    <section
      aria-label={active.title}
      style={style}
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-md border bg-background',
        className,
      )}
    >
      {widgets.length === 1 ? (
        <div className="flex h-10 shrink-0 items-center gap-2 border-b px-3">
          <span className="flex shrink-0 text-muted-foreground [&_svg]:size-4">
            <WidgetIcon widget={active} />
          </span>
          <h2 className="truncate text-sm font-semibold">{active.title}</h2>
        </div>
      ) : (
        <div role="tablist" className="flex h-10 shrink-0 items-end gap-1 overflow-x-auto border-b px-2">
          {widgets.map((widget) => {
            const selected = widget.instance.id === active.instance.id;
            return (
              <button
                key={widget.instance.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => select(widget.instance.id)}
                className={cn(
                  'flex h-9 shrink-0 items-center gap-1.5 border-b-2 px-2 text-sm [&_svg]:size-4',
                  selected
                    ? 'border-primary font-semibold text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <WidgetIcon widget={widget} />
                {widget.title}
              </button>
            );
          })}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">
        {widgets
          .filter((widget) => mounted.has(widget.instance.id))
          .map((widget) => (
            <PanelBody
              key={widget.instance.id}
              widget={widget}
              mapReady={mapReady}
              hidden={widget.instance.id !== active.instance.id}
            />
          ))}
      </div>
    </section>
  );
}
