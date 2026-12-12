import { LoaderCircleIcon, XIcon } from 'lucide-react';
import { useId, type ComponentProps, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { useCoreTranslation } from '@/core/i18n';
import type { ResolvedWidget } from '@/core/widgets/resolve';
import { WidgetHost } from '@/core/widgets/WidgetHost';
import { cn } from '@/lib/utils';

export interface PanelFrameProps extends Omit<ComponentProps<'section'>, 'title'> {
  title: string;
  icon?: ReactNode;
  /** Closes the panel (close button and Escape). Omit it for panels that cannot be closed. */
  onClose?: () => void;
  /** Extra header buttons, before the close button (fold, move...). */
  actions?: ReactNode;
  /** Props for the header element, e.g. drag handlers of a floating panel. */
  headerProps?: HTMLAttributes<HTMLDivElement>;
  /** Accessible name of the close button (defaults to the translated "Close panel"). */
  closeLabel?: string;
}

/**
 * Chrome shared by every panel presentation: header with icon, title, actions
 * and (optional) close button, plus a scrollable body. Escape closes the panel. The
 * frame is focusable (`tabIndex=-1`) so focus can move into it on opening.
 */
export function PanelFrame({
  title,
  icon,
  onClose,
  actions,
  headerProps,
  closeLabel,
  className,
  children,
  onKeyDown,
  ...props
}: PanelFrameProps) {
  const titleId = useId();
  const { t } = useCoreTranslation();

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>): void => {
    onKeyDown?.(event);
    if (onClose && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <section
      aria-labelledby={titleId}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={cn(
        'flex min-h-0 flex-col overflow-hidden bg-background text-foreground outline-none',
        className,
      )}
      {...props}
    >
      <div
        {...headerProps}
        className={cn('flex h-12 shrink-0 items-center gap-2 border-b pr-2 pl-4', headerProps?.className)}
      >
        {icon && <span className="flex shrink-0 text-muted-foreground [&_svg]:size-4">{icon}</span>}
        <h2 id={titleId} className="flex-1 truncate text-sm font-semibold">
          {title}
        </h2>
        {actions}
        {onClose && (
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label={closeLabel ?? t('panel.close')}
            onClick={onClose}
          >
            <XIcon />
          </Button>
        )}
      </div>
      {/* Radix wraps the content in a `display: table` box that grows to the
          longest line; a block keeps widget content within the panel width. */}
      <ScrollArea className="min-h-0 flex-1 [&_[data-slot=scroll-area-viewport]>div]:!block">
        {children}
      </ScrollArea>
    </section>
  );
}

/** Body of one panel widget; waits for the map since widgets may use it. */
export function PanelBody({
  widget,
  mapReady,
  hidden = false,
  containerOpen = true,
}: {
  widget: ResolvedWidget;
  mapReady: boolean;
  hidden?: boolean;
  /** False while the panel around this body is closed but kept mounted. */
  containerOpen?: boolean;
}) {
  const { t } = useCoreTranslation();
  return (
    <div hidden={hidden} className="p-4">
      {mapReady ? (
        <WidgetHost widget={widget} visible={containerOpen && !hidden} />
      ) : (
        <div className="flex justify-center p-2 text-muted-foreground">
          <LoaderCircleIcon className="size-5 animate-spin" aria-label={t('panel.loadingMap')} />
        </div>
      )}
    </div>
  );
}
