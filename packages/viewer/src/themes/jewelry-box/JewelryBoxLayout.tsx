import { useRef } from 'react';
import { useCoreTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import {
  AppHeader,
  FoldablePanel,
  MapArea,
  WidgetLauncherBar,
  mapInsetStyle,
  useElementHeight,
} from '../building-blocks';
import type { LayoutThemeProps } from '../types';

/** Gap, in pixels, between the icon box and the map edges. */
const GAP = 12;

/**
 * Counterpart of the WAB Jewelry Box Theme: a header with the logo, the title
 * and the widget icons on its right, and widgets opening in one foldable panel
 * docked at the side of the map, below the header (right by default). Without
 * header, the icons are grouped in a compact box at the top corner of the map,
 * on the panel side, and the corner map controls are pushed below it. On
 * narrow screens the panel is a bottom sheet that can be minimized or
 * maximized.
 */
export function JewelryBoxLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels, appActions } = slots;
  const { t } = useCoreTranslation();
  const side = layout.panelSide;
  const boxRef = useRef<HTMLDivElement>(null);
  const boxHeight = useElementHeight(boxRef);
  const boxCorner = side === 'right' ? 'top-right' : 'top-left';
  const showBox = !layout.header && widgets.panel.length > 0;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {layout.header && (
        <AppHeader app={app} actions={appActions}>
          <WidgetLauncherBar
            widgets={widgets.panel}
            panels={panels}
            orientation="horizontal"
            tone="header"
            label={t('launcher.widgets')}
            className="min-w-0 shrink overflow-x-auto"
          />
        </AppHeader>
      )}
      <div className="relative flex min-h-0 flex-1">
        <FoldablePanel slots={slots} side={side} />
        <MapArea
          slots={slots}
          style={showBox ? mapInsetStyle({ [boxCorner]: boxHeight > 0 ? boxHeight + GAP : 0 }) : undefined}
        >
          {showBox && (
            <div
              ref={boxRef}
              className={cn(
                'absolute top-3 z-10 rounded-xl border bg-background/95 p-1.5 shadow-lg backdrop-blur',
                side === 'right' ? 'right-3' : 'left-3',
              )}
            >
              <WidgetLauncherBar
                widgets={widgets.panel}
                panels={panels}
                orientation="horizontal"
                label={t('launcher.widgets')}
                className={cn(widgets.panel.length > 4 && 'grid grid-cols-4')}
              />
            </div>
          )}
        </MapArea>
      </div>
    </div>
  );
}
