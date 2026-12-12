import type { PanelSide } from '@ignaciofagian/gisbuilder-config';
import {
  ChevronsDownIcon,
  ChevronsLeftIcon,
  ChevronsRightIcon,
  ChevronsUpIcon,
  Maximize2Icon,
  Minimize2Icon,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import type { LayoutSlots } from '../types';
import { ActivePanel } from './ActivePanel';
import { SHEET_CLASS_NAME, type PanelWindowState } from './FloatingPanel';
import { useIsNarrow } from './hooks';
import { panelWidthStyle } from './map-insets';

export interface FoldablePanelProps {
  slots: LayoutSlots;
  side: PanelSide;
}

/** Narrow-screen presentation of each window state (WAB FoldablePanel in mobile mode). */
const NARROW_CLASS_NAMES: Record<PanelWindowState, string> = {
  normal: SHEET_CLASS_NAME,
  // Only the title bar remains, at the bottom of the screen.
  minimized: 'fixed inset-x-0 bottom-0 z-40 h-12 w-full rounded-t-xl border-t shadow-2xl',
  maximized: 'fixed inset-0 z-40 size-full',
};

/**
 * The WAB FoldablePanel, shared by the Foldable and Jewelry Box themes: one
 * panel docked at the side of the map, full height, that folds to a thin
 * strip without closing. Render it inside a horizontal flex container next
 * to the map; it orders itself on `side`. On narrow screens it is a bottom
 * sheet that can be minimized to its title bar or maximized to full screen.
 * Opening another widget restores it.
 */
export function FoldablePanel({ slots, side }: FoldablePanelProps) {
  const { layout, widgets, panels } = slots;
  const { t } = useCoreTranslation();
  const narrow = useIsNarrow();
  const panelRef = useRef<HTMLElement>(null);

  // The window state is local to the opened panel: opening another widget restores it.
  const [windowState, setWindowState] = useState<PanelWindowState>('normal');
  const [statePanelId, setStatePanelId] = useState(panels.activeId);
  if (statePanelId !== panels.activeId) {
    setStatePanelId(panels.activeId);
    setWindowState('normal');
  }
  const active = widgets.panel.find((widget) => widget.instance.id === panels.activeId);
  const minimized = windowState === 'minimized' && active !== undefined;
  const isFolded = minimized && !narrow;
  // Maximizing only exists on narrow screens, as in WAB.
  const state: PanelWindowState = narrow ? windowState : minimized ? 'minimized' : 'normal';

  // Give the focus back to the panel when the user unfolds or restores it.
  const focusOnRestore = useRef(false);
  useEffect(() => {
    if (!minimized && focusOnRestore.current) {
      focusOnRestore.current = false;
      panelRef.current?.focus({ preventScroll: true });
    }
  }, [minimized]);
  const restore = (): void => {
    focusOnRestore.current = true;
    setWindowState('normal');
  };

  const FoldIcon = side === 'right' ? ChevronsRightIcon : ChevronsLeftIcon;

  return (
    <>
      <ActivePanel
        slots={slots}
        frameRef={panelRef}
        className={
          narrow
            ? NARROW_CLASS_NAMES[state]
            : cn(
                'relative z-10 w-(--panel-width) max-w-[60%] shrink-0',
                side === 'right' ? 'order-last border-l' : 'order-first border-r',
                isFolded && 'hidden',
              )
        }
        style={panelWidthStyle(layout.panelWidth)}
        actions={
          narrow ? (
            <>
              <Button
                variant="ghost"
                size="icon"
                className="size-8"
                aria-label={minimized ? t('panel.unfold', { title: active.title }) : t('panel.fold')}
                aria-expanded={!minimized}
                onClick={() => (minimized ? restore() : setWindowState('minimized'))}
              >
                {minimized ? <ChevronsUpIcon /> : <ChevronsDownIcon />}
              </Button>
              {!minimized && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label={state === 'maximized' ? t('panel.unmaximize') : t('panel.maximize')}
                  onClick={() => setWindowState(state === 'maximized' ? 'normal' : 'maximized')}
                >
                  {state === 'maximized' ? <Minimize2Icon /> : <Maximize2Icon />}
                </Button>
              )}
            </>
          ) : (
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('panel.fold')}
              aria-expanded
              onClick={() => setWindowState('minimized')}
            >
              <FoldIcon />
            </Button>
          )
        }
      />
      {isFolded && <FoldedStrip widget={active} side={side} onUnfold={restore} />}
    </>
  );
}

interface FoldedStripProps {
  widget: ResolvedWidget;
  side: PanelSide;
  onUnfold: () => void;
}

/** What remains of a folded panel: a thin strip that unfolds it. */
function FoldedStrip({ widget, side, onUnfold }: FoldedStripProps) {
  const { t } = useCoreTranslation();
  const UnfoldIcon = side === 'right' ? ChevronsLeftIcon : ChevronsRightIcon;
  return (
    <div
      className={cn(
        'z-10 flex w-11 shrink-0 flex-col items-center gap-3 bg-background py-2',
        side === 'right' ? 'order-last border-l' : 'order-first border-r',
      )}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-8"
        aria-label={t('panel.unfold', { title: widget.title })}
        aria-expanded={false}
        autoFocus
        onClick={onUnfold}
      >
        <UnfoldIcon />
      </Button>
      <WidgetIcon widget={widget} className="size-4 text-muted-foreground" />
      <span className="truncate text-sm font-medium [writing-mode:vertical-rl]">{widget.title}</span>
    </div>
  );
}
