import { useRef } from 'react';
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

/**
 * Counterpart of the WAB Foldable Theme (the Web AppBuilder default): a top
 * header with the logo and title, the panel widget icons on the right of the
 * header, and one panel docked at the side of the map (right by default),
 * full height, that can be folded to a thin strip without closing it.
 * Without header, the icons float over the map on the panel side. On narrow
 * screens the panel is a bottom sheet that can be minimized to its title bar
 * or maximized to full screen.
 */
export function FoldableLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels, appActions } = slots;
  const side = layout.panelSide;
  const launcherBoxRef = useRef<HTMLDivElement>(null);
  const launcherBoxHeight = useElementHeight(launcherBoxRef);
  const launcherCorner = side === 'right' ? 'top-right' : 'top-left';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {layout.header && (
        <AppHeader app={app} actions={appActions}>
          <WidgetLauncherBar
            widgets={widgets.panel}
            panels={panels}
            orientation="horizontal"
            tone="header"
            className="min-w-0 shrink overflow-x-auto"
          />
        </AppHeader>
      )}
      <div className="relative flex min-h-0 flex-1">
        <FoldablePanel slots={slots} side={side} />
        <MapArea
          slots={slots}
          style={layout.header ? undefined : mapInsetStyle({ [launcherCorner]: launcherBoxHeight + 12 })}
        >
          {!layout.header && widgets.panel.length > 0 && (
            <div
              ref={launcherBoxRef}
              className={cn(
                'absolute top-3 z-10 max-w-[calc(100%-1.5rem)] overflow-x-auto rounded-lg bg-header p-1 shadow-lg',
                side === 'right' ? 'right-3' : 'left-3',
              )}
            >
              <WidgetLauncherBar
                widgets={widgets.panel}
                panels={panels}
                orientation="horizontal"
                tone="header"
              />
            </div>
          )}
        </MapArea>
      </div>
    </div>
  );
}
