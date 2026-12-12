import { ChevronDownIcon, ChevronUpIcon } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useCoreTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import {
  AppTitle,
  FloatingPanels,
  MAX_CASCADE_OFFSET,
  MapArea,
  WidgetLauncherBar,
  cascadeOffset,
  mapInsetStyle,
  useElementHeight,
  useIsNarrow,
  useMediaQuery,
  type PanelSize,
} from '../building-blocks';
import type { LayoutThemeProps } from '../types';

/** Gap, in pixels, between the dock bar, the panels and the map edges. */
const GAP = 12;
/** Below this width the centered bar may reach the bottom corners. */
const COMPACT_QUERY = '(max-width: 1023px)';
/** Default panel height of the WAB DartPanel. */
const PANEL_HEIGHT = 450;
/** Smallest size a panel can be resized to. */
const MIN_SIZE: PanelSize = { width: 240, height: 200 };

/**
 * Counterpart of the WAB Dart Theme: no header, a dock bar centered at the
 * bottom of the map with the title and the widget icons (the bar itself can
 * be minimized), and widgets opening as floating panels above it. Several
 * panels can be open at once; each new one cascades 10 px from the previous
 * one. Panels can be dragged, resized and minimized to a square the size of
 * their title bar. On medium screens the bottom corner controls are lifted
 * above the bar; on narrow screens the front-most panel spans the full width
 * just above the bar, over half the map, and can be maximized up to its top.
 */
export function DartLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels } = slots;
  const { t } = useCoreTranslation();
  const narrow = useIsNarrow();
  const compact = useMediaQuery(COMPACT_QUERY);
  const [barMinimized, setBarMinimized] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  const barHeight = useElementHeight(barRef);
  const barInset = compact && barHeight > 0 ? barHeight + GAP : 0;
  const panelBottom = GAP + barHeight + GAP;
  const hasPanels = widgets.panel.length > 0;
  const size = useMemo<PanelSize>(
    () => ({ width: layout.panelWidth, height: PANEL_HEIGHT }),
    [layout.panelWidth],
  );

  // The first panel sits centered above the bar, high enough for the whole cascade to stay above it.
  const firstTop = `max(${GAP}px, 100% - ${panelBottom + size.height + MAX_CASCADE_OFFSET}px)`;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <MapArea slots={slots} style={mapInsetStyle({ 'bottom-left': barInset, 'bottom-right': barInset })}>
        <div
          ref={barRef}
          className={cn(
            'absolute bottom-3 left-1/2 z-10 flex max-w-[calc(100%-1.5rem)] -translate-x-1/2 items-center gap-2 bg-header text-header-foreground shadow-xl',
            barMinimized ? 'rounded-full p-1' : 'rounded-2xl px-2 py-1.5',
          )}
        >
          {barMinimized ? (
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground"
              aria-label={t('launcher.showBar')}
              aria-expanded={false}
              onClick={() => setBarMinimized(false)}
            >
              <ChevronUpIcon />
            </Button>
          ) : (
            <>
              <AppTitle app={app} compact className={cn('max-w-56 px-1', hasPanels && 'max-sm:hidden')} />
              {hasPanels && (
                <>
                  <span aria-hidden className="h-6 w-px shrink-0 bg-header-foreground/30 max-sm:hidden" />
                  <WidgetLauncherBar
                    widgets={widgets.panel}
                    panels={panels}
                    orientation="horizontal"
                    tone="header"
                    label={t('launcher.widgets')}
                    tooltipSide="top"
                    className="min-w-0 overflow-x-auto"
                  />
                </>
              )}
              {slots.appActions}
              <Button
                variant="ghost"
                size="icon"
                className="size-8 shrink-0 text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground"
                aria-label={t('launcher.minimizeBar')}
                aria-expanded
                onClick={() => setBarMinimized(true)}
              >
                <ChevronDownIcon />
              </Button>
            </>
          )}
        </div>
        <FloatingPanels
          slots={slots}
          size={size}
          minSize={MIN_SIZE}
          resizable
          minimize="icon"
          narrow={
            narrow
              ? {
                  // Half the map, so tools that work on it (measure, draw, select...) leave it in sight.
                  normal: {
                    className: 'inset-x-0',
                    style: { bottom: panelBottom, height: `min(55%, 100% - ${panelBottom}px)` },
                  },
                  maximized: { className: 'inset-x-0 top-0', style: { bottom: panelBottom } },
                  minimized: { className: 'inset-x-0 h-12', style: { bottom: panelBottom } },
                }
              : undefined
          }
          placement={(_widget, slot) => {
            const offset = cascadeOffset(slot);
            return {
              left: `calc(max(${GAP}px, 50% - ${size.width / 2}px) + ${offset}px)`,
              top: `calc(${firstTop} + ${offset}px)`,
              maxWidth: `calc(100% - ${2 * GAP + offset}px)`,
              maxHeight: `calc(100% - ${firstTop} - ${panelBottom + offset}px)`,
            };
          }}
        />
      </MapArea>
    </div>
  );
}
