import { CircleAlertIcon } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';

/** Title and one short sentence at the top of every section. */
export function TabHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  return (
    <header className="flex items-start gap-3 border-b px-4 py-3">
      <div className="min-w-0 flex-1">
        <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
        <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </header>
  );
}

export function Section({
  title,
  description,
  actions,
  children,
  className,
}: {
  title: string;
  description?: string;
  /** Small buttons on the right of the title (e.g. "Add"). */
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('space-y-3 border-b px-4 py-4 last:border-b-0', className)}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
            {title}
          </h3>
          {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="-mt-1 flex shrink-0 items-center gap-0.5">{actions}</div>}
      </div>
      {children}
    </section>
  );
}

export interface FieldProps {
  label: string;
  hint?: string;
  error?: string;
  /** Renders the control; receives the id to put on it so the label is linked. */
  children: (id: string) => ReactNode;
  /** Label and control side by side (switches, small inputs). */
  inline?: boolean;
}

/** Label, control, hint and inline validation error. */
export function Field({ label, hint, error, children, inline }: FieldProps) {
  const id = useId();
  return (
    <div className="space-y-1">
      <div className={cn(inline ? 'flex min-h-8 items-center justify-between gap-3' : 'space-y-1.5')}>
        <Label htmlFor={id} className="text-xs font-medium">
          {label}
        </Label>
        {children(id)}
      </div>
      {hint && !error && <p className="text-[11px] leading-snug text-muted-foreground">{hint}</p>}
      {error && <FieldError message={error} />}
    </div>
  );
}

export function FieldError({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-1.5 text-xs text-destructive">
      <CircleAlertIcon className="mt-px size-3.5 shrink-0" />
      {message}
    </p>
  );
}

/** A friendly empty state: what is missing and the one action that fixes it. */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5 rounded-lg border border-dashed px-4 py-6 text-center">
      <div className="text-muted-foreground/70 [&_svg]:size-6">{icon}</div>
      <p className="text-sm font-medium">{title}</p>
      <p className="max-w-64 text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
