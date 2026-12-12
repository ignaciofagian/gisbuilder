import type { LucideIcon } from 'lucide-react';
import { DynamicIcon, type IconName } from 'lucide-react/dynamic';
import type { ResolvedWidget } from './resolve';
import { PuzzleIcon } from 'lucide-react';

/** The instance icon (by Lucide name) when configured, otherwise the widget's default icon. */
export function WidgetIcon({ widget, className }: { widget: ResolvedWidget; className?: string }) {
  if (widget.instance.icon) {
    return (
      <DynamicIcon
        name={widget.instance.icon as IconName}
        className={className}
        fallback={() => <PuzzleIcon className={className} />}
      />
    );
  }
  const Icon: LucideIcon = widget.definition?.icon ?? PuzzleIcon;
  return <Icon className={className} />;
}
