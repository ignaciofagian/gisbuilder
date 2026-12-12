import { XIcon } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { closeInspector } from '~/router';

/**
 * The right-hand panel that edits the selected item (a widget, a layer, a
 * group). Unlike a dialog it leaves the preview visible and live, so every
 * change can be seen as it is made. Escape closes it.
 */
export function Inspector({
  icon,
  title,
  subtitle,
  children,
  footer,
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // Leave Escape to open menus, selects and dialogs.
      if ((event.target as HTMLElement | null)?.closest('[role="dialog"], [role="listbox"], [role="menu"]'))
        return;
      closeInspector();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <aside
      ref={ref}
      aria-label={`${title} settings`}
      className="flex w-[340px] shrink-0 flex-col overflow-hidden border-l bg-background animate-in slide-in-from-right-4 fade-in-0 duration-150"
    >
      <header className="flex items-center gap-2.5 border-b px-3 py-2.5">
        {icon}
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-sm font-semibold">{title}</h2>
          {subtitle && <p className="truncate text-[11px] text-muted-foreground">{subtitle}</p>}
        </div>
        <Button variant="ghost" size="icon-sm" aria-label="Close" onClick={closeInspector}>
          <XIcon />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      {footer && <footer className="flex items-center gap-2 border-t px-3 py-2">{footer}</footer>}
    </aside>
  );
}

/** A block of fields in the inspector. */
export function InspectorSection({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b px-4 py-4 last:border-b-0">
      {title && (
        <h3 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">{title}</h3>
      )}
      {children}
    </section>
  );
}
