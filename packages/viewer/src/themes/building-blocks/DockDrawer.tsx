import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@/components/ui/button';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import type { DockController, LayoutSlots } from '../types';
import { useEverOpened } from './hooks';

export const MIN_DOCK_HEIGHT = 120;
const KEYBOARD_STEP = 24;

/** Keeps the drawer between its minimum and 80% of the viewport. Exported for tests. */
export function clampDockHeight(height: number, viewportHeight: number): number {
  return Math.round(
    Math.min(Math.max(height, MIN_DOCK_HEIGHT), Math.max(MIN_DOCK_HEIGHT, viewportHeight * 0.8)),
  );
}

export interface DockDrawerProps {
  slots: LayoutSlots;
  className?: string;
}

/**
 * Collapsible, resizable bottom drawer for `dock` widgets (attribute tables
 * and other wide content). Several dock widgets are shown as tabs. The bar
 * stays visible when collapsed so the drawer can always be reopened.
 */
export function DockDrawer({ slots, className }: DockDrawerProps) {
  const { dock, widgets, mapReady, layout } = slots;
  const { t } = useCoreTranslation();
  const [height, setHeight] = useState(layout.dockHeight);
  const bodyId = useId();
  const tabsId = useId();
  const active = widgets.dock.find((widget) => widget.instance.id === dock.activeId) ?? widgets.dock[0];
  const everOpened = useEverOpened(dock.open && active ? [active.instance.id] : []);

  if (!active) return null;
  const tabId = (widget: ResolvedWidget): string => `${tabsId}-${widget.instance.id}`;

  return (
    <section
      aria-label={t('dock.region')}
      className={cn('relative z-10 flex shrink-0 flex-col border-t bg-background', className)}
    >
      {dock.open && <ResizeHandle height={height} onResize={setHeight} controls={bodyId} />}
      <div className="flex h-10 shrink-0 items-center gap-2 pr-2 pl-3">
        {widgets.dock.length > 1 ? (
          <DockTabs
            widgets={widgets.dock}
            dock={dock}
            activeId={active.instance.id}
            tabId={tabId}
            panelId={bodyId}
          />
        ) : (
          <h2 id={tabId(active)} className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
            <WidgetIcon widget={active} className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate">{active.title}</span>
          </h2>
        )}
        <Button
          variant="ghost"
          size="icon"
          className="size-8 shrink-0"
          aria-label={dock.open ? t('dock.collapse') : t('dock.expand')}
          aria-expanded={dock.open}
          aria-controls={bodyId}
          onClick={() => dock.setOpen(!dock.open)}
        >
          {dock.open ? <ChevronDownIcon /> : <ChevronUpIcon />}
        </Button>
      </div>
      <div
        id={bodyId}
        role={widgets.dock.length > 1 ? 'tabpanel' : 'region'}
        aria-labelledby={tabId(active)}
        hidden={!dock.open}
        style={{ height }}
        className="max-h-[80dvh] min-h-0 overflow-auto border-t max-sm:max-h-[50dvh]"
      >
        {widgets.dock
          .filter((widget) => everOpened.has(widget.instance.id))
          .map((widget) => (
            <div
              key={widget.instance.id}
              hidden={widget.instance.id !== active.instance.id}
              className="h-full"
            >
              {mapReady && (
                <WidgetHost
                  widget={widget}
                  visible={dock.open && widget.instance.id === active.instance.id}
                />
              )}
            </div>
          ))}
      </div>
    </section>
  );
}

interface DockTabsProps {
  widgets: readonly ResolvedWidget[];
  dock: DockController;
  activeId: string;
  tabId: (widget: ResolvedWidget) => string;
  panelId: string;
}

/** WAI-ARIA tabs with automatic activation and roving tab index. */
function DockTabs({ widgets, dock, activeId, tabId, panelId }: DockTabsProps) {
  const { t } = useCoreTranslation();
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = widgets.findIndex((widget) => widget.instance.id === activeId);
    const targets: Record<string, number> = {
      ArrowLeft: (index - 1 + widgets.length) % widgets.length,
      ArrowRight: (index + 1) % widgets.length,
      Home: 0,
      End: widgets.length - 1,
    };
    const target = targets[event.key];
    const widget = target === undefined ? undefined : widgets[target];
    if (!widget) return;
    event.preventDefault();
    dock.activate(widget.instance.id);
    document.getElementById(tabId(widget))?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={t('dock.tabs')}
      onKeyDown={onKeyDown}
      className="flex min-w-0 flex-1 gap-1 overflow-x-auto"
    >
      {widgets.map((widget) => {
        const selected = widget.instance.id === activeId;
        return (
          <button
            key={widget.instance.id}
            id={tabId(widget)}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            data-widget-id={widget.instance.id}
            tabIndex={selected ? 0 : -1}
            onClick={() => dock.activate(widget.instance.id)}
            className={cn(
              'flex h-8 shrink-0 items-center gap-2 rounded-md px-3 text-sm font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
              selected ? 'bg-accent text-accent-foreground' : 'text-muted-foreground hover:bg-accent/60',
            )}
          >
            <WidgetIcon widget={widget} className="size-4" />
            {widget.title}
          </button>
        );
      })}
    </div>
  );
}

interface ResizeHandleProps {
  height: number;
  onResize: (height: number) => void;
  controls: string;
}

/** Horizontal splitter on top of the drawer: drag it, or use the arrow keys when focused. */
function ResizeHandle({ height, onResize, controls }: ResizeHandleProps) {
  const { t } = useCoreTranslation();
  const drag = useRef<{ pointerId: number; startY: number; startHeight: number } | null>(null);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startY: event.clientY, startHeight: height };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>): void => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    onResize(clampDockHeight(current.startHeight + current.startY - event.clientY, window.innerHeight));
  };
  const onPointerEnd = (event: PointerEvent<HTMLDivElement>): void => {
    if (drag.current?.pointerId === event.pointerId) drag.current = null;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const deltas: Record<string, number> = { ArrowUp: KEYBOARD_STEP, ArrowDown: -KEYBOARD_STEP };
    const delta = deltas[event.key];
    if (delta === undefined) return;
    event.preventDefault();
    onResize(clampDockHeight(height + delta, window.innerHeight));
  };

  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label={t('dock.resize')}
      aria-controls={controls}
      aria-valuenow={height}
      aria-valuemin={MIN_DOCK_HEIGHT}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onKeyDown={onKeyDown}
      className="group absolute inset-x-0 -top-1.5 z-10 flex h-3 cursor-row-resize touch-none items-center justify-center outline-none"
    >
      <span className="h-1 w-10 rounded-full bg-border transition-colors group-hover:bg-muted-foreground group-focus-visible:bg-ring" />
    </div>
  );
}
