import { useMemo, useRef } from 'react';
import { useCoreTranslation } from '@/core/i18n';
import {
  AppTitle,
  FloatingPanels,
  MapArea,
  WidgetLauncherBar,
  mapInsetStyle,
  tilePosition,
  useElementHeight,
  useElementSize,
  useIsNarrow,
  type PanelSize,
} from '../building-blocks';
import type { LayoutThemeProps } from '../types';

/** Gap, in pixels, between the floating chrome, the panels and the map edges. */
const GAP = 12;
/** Default panel height of the WAB LaunchpadPanel. */
const PANEL_HEIGHT = 480;

/**
 * Counterpart of the WAB Launchpad Theme: no full header, a small title box
 * floating at the top-left of the map, an anchor bar of widget icons along
 * the bottom-left, and widgets opening as floating panels (several at once)
 * tiled left to right below the title box, wrapping into rows. Panels can be
 * dragged, resized (never below their default size) and minimized to a
 * draggable icon. On narrow screens the anchor bar spans the whole width and
 * the front-most panel fills the bottom half of the map, with a maximize
 * button.
 */
export function LaunchpadLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels } = slots;
  const { t } = useCoreTranslation();
  const narrow = useIsNarrow();
  const mapRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const area = useElementSize(mapRef);
  const titleHeight = useElementHeight(titleRef);
  const barHeight = useElementHeight(barRef);
  const barInset = barHeight > 0 ? barHeight + GAP : 0;
  const size = useMemo<PanelSize>(
    () => ({ width: layout.panelWidth, height: PANEL_HEIGHT }),
    [layout.panelWidth],
  );
  const origin = { left: GAP, top: titleHeight + 2 * GAP };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <MapArea
        ref={mapRef}
        slots={slots}
        style={mapInsetStyle({
          'top-left': titleHeight + GAP,
          'bottom-left': barInset,
          'bottom-right': narrow ? barInset : 0,
        })}
      >
        <div
          ref={titleRef}
          className="absolute top-3 left-3 z-10 max-w-[min(22rem,calc(100%-1.5rem))] rounded-lg bg-header px-3 py-2 text-header-foreground shadow-lg"
        >
          <div className="flex items-center gap-2">
            <AppTitle app={app} compact={narrow} className="flex-1" />
            {slots.appActions}
          </div>
        </div>
        {widgets.panel.length > 0 && (
          <div
            ref={barRef}
            className="absolute bottom-3 left-3 z-10 max-w-[calc(100%-1.5rem)] overflow-x-auto rounded-full bg-header p-1.5 shadow-lg max-sm:right-3"
          >
            <WidgetLauncherBar
              widgets={widgets.panel}
              panels={panels}
              orientation="horizontal"
              tone="header"
              label={t('launcher.widgets')}
              tooltipSide="top"
              buttonClassName="rounded-full"
            />
          </div>
        )}
        <FloatingPanels
          slots={slots}
          size={size}
          resizable
          minimize="icon"
          narrow={
            narrow
              ? {
                  normal: { className: 'inset-x-0', style: { top: '50%', bottom: barInset } },
                  maximized: { className: 'inset-x-0 top-0', style: { bottom: barInset } },
                  minimized: { className: 'inset-x-0 h-12', style: { bottom: barInset } },
                }
              : undefined
          }
          placement={(_widget, slot) => {
            const { left, top } = tilePosition(slot, {
              area,
              size,
              origin,
              gap: GAP,
              bottom: barInset + GAP,
            });
            return {
              left,
              top,
              maxWidth: `calc(100% - ${left + GAP}px)`,
              maxHeight: `calc(100% - ${top + barInset + GAP}px)`,
            };
          }}
        />
      </MapArea>
    </div>
  );
}
