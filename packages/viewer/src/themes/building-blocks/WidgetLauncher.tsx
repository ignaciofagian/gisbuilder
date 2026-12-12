import type { KeyboardEvent, ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetIcon } from '@/core/widgets/WidgetIcon';
import { cn } from '@/lib/utils';
import type { PanelController } from '../types';

/**
 * Surface the launcher sits on: `surface` for background-colored chrome,
 * `header` for header-colored chrome (header, title boxes, dark bars).
 */
export type LauncherTone = 'surface' | 'header';

type TooltipSide = 'top' | 'right' | 'bottom' | 'left';

const TONE_CLASSES: Record<LauncherTone, { idle: string; active: string }> = {
  surface: {
    idle: 'text-foreground',
    active: 'bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground',
  },
  header: {
    idle: 'text-header-foreground hover:bg-header-foreground/15 hover:text-header-foreground',
    active:
      'bg-header-foreground/25 text-header-foreground hover:bg-header-foreground/30 hover:text-header-foreground',
  },
};

export interface WidgetLauncherButtonProps {
  widget: ResolvedWidget;
  active: boolean;
  onClick: () => void;
  tone?: LauncherTone;
  tooltipSide?: TooltipSide;
  className?: string;
}

/** Icon button that opens a widget, with its title as tooltip and accessible name. */
export function WidgetLauncherButton({
  widget,
  active,
  onClick,
  tone = 'surface',
  tooltipSide = 'bottom',
  className,
}: WidgetLauncherButtonProps) {
  const toneClasses = TONE_CLASSES[tone];
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={widget.title}
          aria-pressed={active}
          data-widget-id={widget.instance.id}
          data-launcher-item=""
          className={cn(active ? toneClasses.active : toneClasses.idle, className)}
          onClick={onClick}
        >
          <WidgetIcon widget={widget} className="size-5" />
        </Button>
      </TooltipTrigger>
      <TooltipContent side={tooltipSide}>{widget.title}</TooltipContent>
    </Tooltip>
  );
}

export interface WidgetLauncherBarProps {
  widgets: readonly ResolvedWidget[];
  panels: PanelController;
  orientation: 'horizontal' | 'vertical';
  /** Accessible name of the toolbar (defaults to the translated "Tools"). */
  label?: string;
  tone?: LauncherTone;
  tooltipSide?: TooltipSide;
  className?: string;
  buttonClassName?: string;
  /** What a launcher does when clicked. Defaults to toggling the widget's panel. */
  onActivate?: (widgetId: string) => void;
  /**
   * Extra items after the launchers (e.g. a "more" menu). Buttons marked with
   * `data-launcher-item` join the arrow-key navigation.
   */
  children?: ReactNode;
}

const PREVIOUS_KEYS: Record<WidgetLauncherBarProps['orientation'], string> = {
  horizontal: 'ArrowLeft',
  vertical: 'ArrowUp',
};
const NEXT_KEYS: Record<WidgetLauncherBarProps['orientation'], string> = {
  horizontal: 'ArrowRight',
  vertical: 'ArrowDown',
};

/**
 * Toolbar with one launcher per `panel` widget. Arrow keys (plus Home/End)
 * move the focus between launchers, as in a WAI-ARIA toolbar.
 */
export function WidgetLauncherBar({
  widgets,
  panels,
  orientation,
  label,
  tone,
  tooltipSide,
  className,
  buttonClassName,
  onActivate,
  children,
}: WidgetLauncherBarProps) {
  const { t } = useCoreTranslation();
  if (widgets.length === 0) return null;
  const activate = onActivate ?? ((widgetId: string) => panels.toggle(widgetId));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const buttons = [
      ...event.currentTarget.querySelectorAll<HTMLButtonElement>('button[data-launcher-item]'),
    ];
    const index = buttons.findIndex((button) => button === document.activeElement);
    if (index < 0) return;
    const targets: Record<string, number> = {
      [PREVIOUS_KEYS[orientation]]: (index - 1 + buttons.length) % buttons.length,
      [NEXT_KEYS[orientation]]: (index + 1) % buttons.length,
      Home: 0,
      End: buttons.length - 1,
    };
    const target = targets[event.key];
    if (target === undefined) return;
    event.preventDefault();
    buttons[target]?.focus();
  };

  return (
    <div
      role="toolbar"
      aria-label={label ?? t('launcher.tools')}
      aria-orientation={orientation}
      onKeyDown={onKeyDown}
      className={cn(
        'flex gap-1',
        orientation === 'vertical' ? 'flex-col items-center' : 'items-center',
        className,
      )}
    >
      {widgets.map((widget) => (
        <WidgetLauncherButton
          key={widget.instance.id}
          widget={widget}
          active={panels.isOpen(widget.instance.id)}
          onClick={() => activate(widget.instance.id)}
          tone={tone}
          tooltipSide={tooltipSide}
          className={buttonClassName}
        />
      ))}
      {children}
    </div>
  );
}
