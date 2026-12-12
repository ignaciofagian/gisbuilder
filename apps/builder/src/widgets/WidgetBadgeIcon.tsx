import type { WidgetInstanceInput } from '@ignaciofagian/gisbuilder-config';
import { PuzzleIcon } from 'lucide-react';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import { cn } from '@/lib/utils';
import { widgetRegistry } from '~/registries';

/** The widget's icon in a soft tile: the instance icon when set, otherwise the widget type's. */
export function WidgetBadgeIcon({
  widget,
  type,
  className,
}: {
  widget?: Pick<WidgetInstanceInput, 'icon' | 'type'>;
  type?: string;
  className?: string;
}) {
  const definition = widgetRegistry.get(widget?.type ?? type ?? '');
  const Icon = definition?.icon ?? PuzzleIcon;
  return (
    <span
      className={cn(
        'flex size-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary [&_svg]:size-4',
        className,
      )}
    >
      {widget?.icon ? <DynamicIcon name={widget.icon as IconName} fallback={() => <Icon />} /> : <Icon />}
    </span>
  );
}

/** Title shown for an instance: its own title, else the widget type's. */
export function widgetTitle(widget: Pick<WidgetInstanceInput, 'title' | 'type'>): string {
  return widget.title || widgetRegistry.get(widget.type)?.title || widget.type;
}
