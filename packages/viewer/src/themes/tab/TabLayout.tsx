import { ChevronsLeftIcon, ChevronsRightIcon, EllipsisIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import {
  ActivePanel,
  AppHeader,
  MapArea,
  WidgetLauncherBar,
  panelWidthStyle,
  useIsNarrow,
} from '../building-blocks';
import type { LayoutThemeProps, PanelController } from '../types';
import { splitTabs } from './tabs';

/** Width of the collapsed sidebar (WAB Tab theme). */
const COLLAPSED_CLASS_NAME = 'w-[55px]';
/** Width of the expanded sidebar: the panel width, at most 80% of the screen. */
const EXPANDED_CLASS_NAME = 'w-[min(80%,var(--panel-width))]';
/** Width of the expanded sidebar on narrow screens, where it covers the map. */
const NARROW_EXPANDED_CLASS_NAME = 'w-[min(calc(100vw-3rem),var(--panel-width))]';

/**
 * Counterpart of the WAB Tab Theme: a header on top and a sidebar at the side
 * (left by default) that takes room from the map instead of covering it.
 * Collapsed, the sidebar is a narrow strip of widget tabs; selecting a tab
 * expands it to show that widget's panel. Panels have no close button: only
 * the sidebar collapses. Up to five tabs are shown, else four plus a "more"
 * tab listing the rest. The sidebar starts collapsed unless a widget opens
 * on start. On narrow screens the expanded sidebar covers the map instead,
 * which would otherwise be left as a strip too thin to use.
 */
export function TabLayout({ slots }: LayoutThemeProps) {
  const { app, layout, widgets, panels } = slots;
  const { t } = useCoreTranslation();
  const left = layout.panelSide === 'left';
  const narrow = useIsNarrow();
  // The sidebar is expanded while a panel is open; collapsing closes it (and releases its map tools).
  const expanded = panels.activeId !== null;

  // Expanding again reopens the last selected tab.
  const [lastId, setLastId] = useState(panels.activeId);
  if (panels.activeId !== null && panels.activeId !== lastId) setLastId(panels.activeId);
  const expand = (): void => {
    const id = lastId ?? widgets.panel[0]?.instance.id;
    if (id) panels.open(id);
  };

  const { visible, overflow } = splitTabs(widgets.panel);
  const ToggleIcon = expanded === left ? ChevronsLeftIcon : ChevronsRightIcon;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {layout.header && <AppHeader app={app} actions={slots.appActions} />}
      <div className={cn('relative flex min-h-0 flex-1', !left && 'flex-row-reverse')}>
        {widgets.panel.length > 0 && (
          // On narrow screens the collapsed strip keeps its room and the expanded sidebar overlays the map.
          <div className={cn('relative z-20 flex shrink-0', narrow && COLLAPSED_CLASS_NAME)}>
            <aside
              aria-label={t('sidebar.label')}
              style={panelWidthStyle(layout.panelWidth)}
              className={cn(
                'z-10 flex shrink-0 flex-col bg-background transition-[width] duration-200 motion-reduce:transition-none',
                left ? 'border-r' : 'border-l',
                narrow && cn('absolute inset-y-0', left ? 'left-0' : 'right-0', expanded && 'shadow-xl'),
                expanded ? (narrow ? NARROW_EXPANDED_CLASS_NAME : EXPANDED_CLASS_NAME) : COLLAPSED_CLASS_NAME,
              )}
            >
              <div
                className={cn(
                  'flex shrink-0 gap-1 p-1.5',
                  expanded ? 'items-center border-b' : 'min-h-0 flex-col items-center',
                )}
              >
                <WidgetLauncherBar
                  widgets={visible}
                  panels={panels}
                  orientation={expanded ? 'horizontal' : 'vertical'}
                  label={t('launcher.panels')}
                  tooltipSide={expanded ? 'bottom' : left ? 'right' : 'left'}
                  onActivate={(widgetId) => panels.open(widgetId)}
                  className={cn(expanded ? 'min-w-0 flex-1 overflow-x-auto' : 'order-last overflow-y-auto')}
                >
                  {overflow.length > 0 && (
                    <MoreTabs
                      widgets={overflow}
                      panels={panels}
                      side={expanded ? 'bottom' : left ? 'right' : 'left'}
                    />
                  )}
                </WidgetLauncherBar>
                <Button
                  variant="ghost"
                  size="icon"
                  className="shrink-0"
                  aria-label={expanded ? t('sidebar.collapse') : t('sidebar.expand')}
                  aria-expanded={expanded}
                  onClick={expanded ? () => panels.closeAll() : expand}
                >
                  <ToggleIcon />
                </Button>
              </div>
              <ActivePanel slots={slots} closable={false} className="min-h-0 flex-1" />
            </aside>
          </div>
        )}
        <MapArea slots={slots} />
      </div>
    </div>
  );
}

interface MoreTabsProps {
  widgets: readonly ResolvedWidget[];
  panels: PanelController;
  side: 'right' | 'left' | 'bottom';
}

/** The "more" tab: a menu with the tabs that do not fit. Highlighted when one of them is open. */
function MoreTabs({ widgets, panels, side }: MoreTabsProps) {
  const { t } = useCoreTranslation();
  const active = widgets.some((widget) => widget.instance.id === panels.activeId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('launcher.more')}
          data-launcher-item=""
          className={cn(
            active
              ? 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground'
              : 'text-foreground',
          )}
        >
          <EllipsisIcon className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent side={side} align="start">
        {widgets.map((widget) => {
          const selected = widget.instance.id === panels.activeId;
          return (
            <DropdownMenuItem
              key={widget.instance.id}
              aria-current={selected || undefined}
              className={cn(selected && 'bg-accent font-medium')}
              onSelect={() => panels.open(widget.instance.id)}
            >
              <WidgetIcon widget={widget} />
              {widget.title}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
