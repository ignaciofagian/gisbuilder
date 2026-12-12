import {
  ChevronsDownIcon,
  ChevronsUpIcon,
  GripIcon,
  Maximize2Icon,
  Minimize2Icon,
  MinusIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import type { LayoutSlots } from '../types';
import { useEverOpened, usePanelFocus } from './hooks';
import { assignPanelSlots, type PanelSize } from './panel-placement';
import { PanelBody, PanelFrame } from './PanelFrame';
import { useDraggable } from './use-draggable';
import { useResizable } from './use-resizable';

/** Bottom sheet presentation used by docked themes on narrow screens. */
export const SHEET_CLASS_NAME =
  'fixed inset-x-0 bottom-0 z-40 h-[60dvh] w-full rounded-t-xl border-t shadow-2xl';

/** Height of a panel's title bar, which is all a panel folded to its title bar shows. */
export const TITLE_BAR_HEIGHT = 48;

/**
 * Narrow-screen states of a bottom sheet, as WAB's panels in mobile mode: half
 * the screen, folded to its title bar at the bottom, or the whole screen.
 */
export const SHEET_PRESENTATIONS = {
  normal: { className: SHEET_CLASS_NAME },
  minimized: { className: 'fixed inset-x-0 bottom-0 z-40 h-12 w-full rounded-t-xl border-t shadow-2xl' },
  maximized: { className: 'fixed inset-0 z-40 size-full' },
} satisfies Required<NarrowPanelPresentation>;

/** Window state of a panel: as opened, reduced to an icon or a title bar, or filling its area. */
export type PanelWindowState = 'normal' | 'minimized' | 'maximized';

/** Position and size classes plus inline style of one panel presentation. */
export interface PanelPresentation {
  className?: string;
  style?: CSSProperties;
}

/**
 * Fixed presentation of the panels on narrow screens: they cannot be moved,
 * resized nor minimized, and only the front-most one shows.
 */
export interface NarrowPanelPresentation {
  normal: PanelPresentation;
  /** Presentation when maximized; omit it to hide the maximize button. */
  maximized?: PanelPresentation;
  /** Presentation when folded to its title bar; omit it to hide the fold button. */
  minimized?: PanelPresentation;
}

/**
 * How a floating window minimizes, following the WAB panel it stands for:
 *
 * - `icon`: to a draggable square with the widget icon, as the floating
 *   windows of the Launchpad and Dart themes;
 * - `title-bar`: folded to its title bar, in place, as WAB's on-screen
 *   widget panels and the Foldable panel.
 */
export type PanelMinimize = 'icon' | 'title-bar';

/** What the user can do with a floating panel (wide screens). */
export interface FloatingPanelFeatures {
  /** Default size of the window. */
  size: PanelSize;
  /** Resizable from its bottom-right corner, never below `minSize`. */
  resizable?: boolean;
  /** Minimum size when resizable. Defaults to `size`, as in WAB. */
  minSize?: PanelSize;
  /** How the window minimizes on wide screens; omit it to disallow minimizing. */
  minimize?: PanelMinimize;
  /** Show a maximize button (the panel then fills the map area). */
  maximizable?: boolean;
}

export interface FloatingPanelProps extends FloatingPanelFeatures {
  widget: ResolvedWidget;
  open: boolean;
  mapReady: boolean;
  /** Front-most panel: rendered above the others. */
  front: boolean;
  zIndex: number;
  onClose: () => void;
  onBringToFront: () => void;
  /** Position of the window relative to the map area (`left`, `top`, maximum sizes...). */
  position?: CSSProperties;
  /** Fixed presentation used instead of the floating window (narrow screens). */
  narrow?: NarrowPanelPresentation;
}

/**
 * A non-modal panel floating over the map. It can be moved with the header
 * (pointer) or the grip button (arrow keys), and optionally resized,
 * minimized to a draggable square and maximized. It closes with Escape, takes
 * the focus when opened and gives it back when closed. Closing it resets its
 * position, size and window state, as WAB recreates its panels.
 */
export function FloatingPanel({
  widget,
  open,
  mapReady,
  front,
  zIndex,
  onClose,
  onBringToFront,
  position,
  narrow,
  size,
  resizable = false,
  minSize,
  minimize,
  maximizable = false,
}: FloatingPanelProps) {
  const { t } = useCoreTranslation();
  const windowRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLElement>(null);
  const [windowState, setWindowState] = useState<PanelWindowState>('normal');
  const floating = narrow === undefined;
  const canMinimize = floating ? minimize !== undefined : narrow.minimized !== undefined;
  // Narrow sheets always fold to their title bar.
  const minimizeTo: PanelMinimize = floating ? (minimize ?? 'icon') : 'title-bar';
  const canMaximize = floating ? maximizable : narrow.maximized !== undefined;
  const minimized = canMinimize && windowState === 'minimized';
  const maximized = canMaximize && windowState === 'maximized';
  const draggable = floating && !maximized;
  const canResize = floating && resizable && !maximized && !minimized;

  const move = useDraggable(windowRef, draggable);
  const resize = useResizable(windowRef, minSize ?? size, canResize);
  usePanelFocus(frameRef, open ? widget.instance.id : null);

  // Closing resets the window, as WAB destroys its panels on close.
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    if (!open) {
      setWindowState('normal');
      move.reset();
      resize.reset();
    }
  }

  // Give the focus back to the panel when it is restored from its minimized square.
  const focusOnRestore = useRef(false);
  useEffect(() => {
    if (!minimized && focusOnRestore.current) {
      focusOnRestore.current = false;
      frameRef.current?.focus({ preventScroll: true });
    }
  }, [minimized]);

  const bringToFront = (): void => {
    if (!front) onBringToFront();
  };
  const restore = (): void => {
    focusOnRestore.current = true;
    setWindowState('normal');
  };

  const iconified = minimized && minimizeTo === 'icon';
  const folded = minimized && minimizeTo === 'title-bar';

  let presentation: PanelPresentation;
  if (!floating) {
    presentation = (maximized && narrow.maximized) || (minimized && narrow.minimized) || narrow.normal;
  } else if (maximized) {
    presentation = { className: 'inset-0' };
  } else if (iconified) {
    presentation = {
      style: {
        // A minimized square keeps the position but not the maximum sizes.
        left: position?.left,
        top: position?.top,
        right: position?.right,
        bottom: position?.bottom,
        width: TITLE_BAR_HEIGHT,
        height: TITLE_BAR_HEIGHT,
        transform: `translate(${move.offset.x}px, ${move.offset.y}px)`,
      },
    };
  } else {
    const current = resize.size ?? size;
    presentation = {
      style: {
        ...position,
        width: current.width,
        height: folded ? TITLE_BAR_HEIGHT : current.height,
        transform: `translate(${move.offset.x}px, ${move.offset.y}px)`,
      },
    };
  }

  const title = widget.title;

  return (
    <div
      ref={windowRef}
      hidden={!open}
      data-panel-id={widget.instance.id}
      data-window-state={windowState}
      onPointerDownCapture={bringToFront}
      onFocusCapture={bringToFront}
      className={cn('absolute', presentation.className)}
      style={{ ...presentation.style, zIndex }}
    >
      {iconified && (
        <button
          type="button"
          autoFocus
          aria-label={t('panel.restore', { title })}
          title={title}
          data-drag-grip=""
          {...move.handleProps}
          {...move.keyboardProps}
          onClick={() => {
            if (!move.wasDragged()) restore();
          }}
          className="flex size-full cursor-move touch-none items-center justify-center rounded-lg border bg-background text-foreground shadow-xl outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 [&_svg]:size-5"
        >
          <WidgetIcon widget={widget} />
        </button>
      )}
      <PanelFrame
        ref={frameRef}
        role="dialog"
        aria-modal={false}
        hidden={iconified}
        title={title}
        icon={<WidgetIcon widget={widget} />}
        onClose={onClose}
        headerProps={
          draggable ? { ...move.handleProps, className: 'cursor-move touch-none select-none' } : undefined
        }
        actions={
          <>
            {draggable && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8 cursor-move touch-none"
                aria-label={t('panel.move', { title })}
                data-drag-grip=""
                {...move.keyboardProps}
              >
                <GripIcon />
              </Button>
            )}
            {canMinimize && minimizeTo === 'icon' && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={t('panel.minimize')}
                onClick={() => setWindowState('minimized')}
              >
                <MinusIcon />
              </Button>
            )}
            {canMinimize && minimizeTo === 'title-bar' && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={folded ? t('panel.unfold', { title }) : t('panel.fold')}
                aria-expanded={!folded}
                onClick={() => (folded ? restore() : setWindowState('minimized'))}
              >
                {folded ? <ChevronsUpIcon /> : <ChevronsDownIcon />}
              </Button>
            )}
            {canMaximize && !folded && (
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={maximized ? t('panel.unmaximize') : t('panel.maximize')}
                onClick={() => setWindowState(maximized ? 'normal' : 'maximized')}
              >
                {maximized ? <Minimize2Icon /> : <Maximize2Icon />}
              </Button>
            )}
          </>
        }
        className={cn('size-full', draggable ? 'rounded-lg border shadow-xl' : 'border-t shadow-2xl')}
      >
        <PanelBody widget={widget} mapReady={mapReady} containerOpen={open} />
      </PanelFrame>
      {canResize && (
        <span
          role="button"
          tabIndex={0}
          aria-label={t('panel.resize', { title })}
          {...resize.handleProps}
          className="absolute right-0 bottom-0 size-4 cursor-se-resize touch-none rounded-br-lg outline-none after:absolute after:right-1 after:bottom-1 after:size-2 after:border-r-2 after:border-b-2 after:border-muted-foreground/60 focus-visible:ring-[3px] focus-visible:ring-ring/50"
        />
      )}
    </div>
  );
}

export interface FloatingPanelsProps extends FloatingPanelFeatures {
  slots: LayoutSlots;
  /**
   * Position of a floating window (`left`, `top`, optional maximum sizes),
   * from its placement slot: 0 for the first open panel, then the lowest free
   * one (see `assignPanelSlots`).
   */
  placement: (widget: ResolvedWidget, slot: number) => CSSProperties;
  /** Fixed presentation for narrow screens: only the front-most panel shows. */
  narrow?: NarrowPanelPresentation;
}

/**
 * Hosts every `panel` widget as a floating panel. Panels are mounted on their
 * first opening and kept mounted (hidden) afterwards.
 */
export function FloatingPanels({ slots, placement, narrow, ...features }: FloatingPanelsProps) {
  const { panels, widgets, mapReady } = slots;
  const everOpened = useEverOpened(panels.openIds);

  // Derived state: a panel keeps its slot while it stays open.
  const [panelSlots, setPanelSlots] = useState<ReadonlyMap<string, number>>(() =>
    assignPanelSlots(new Map(), panels.openIds),
  );
  const nextSlots = assignPanelSlots(panelSlots, panels.openIds);
  if (nextSlots !== panelSlots) setPanelSlots(nextSlots);

  return (
    <>
      {widgets.panel.map((widget) => {
        const id = widget.instance.id;
        if (!everOpened.has(id)) return null;
        const stackIndex = panels.openIds.indexOf(id);
        const front = id === panels.activeId;
        const open = stackIndex >= 0 && (!narrow || front);
        return (
          <FloatingPanel
            key={id}
            {...features}
            widget={widget}
            open={open}
            mapReady={mapReady}
            front={front}
            zIndex={20 + Math.max(stackIndex, 0)}
            onClose={() => panels.close(id)}
            onBringToFront={() => panels.open(id)}
            position={placement(widget, nextSlots.get(id) ?? 0)}
            narrow={narrow}
          />
        );
      })}
    </>
  );
}
