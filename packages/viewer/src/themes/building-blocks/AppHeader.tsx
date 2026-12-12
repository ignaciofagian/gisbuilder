import type { AppInfo } from '@ignaciofagian/gisbuilder-config';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface AppTitleProps {
  app: AppInfo;
  /** Hide the subtitle (compact boxes and bars). */
  compact?: boolean;
  /** The heading level element used for the title. */
  as?: 'h1' | 'p';
  className?: string;
}

/** Logo, title and subtitle. Colors are inherited from the surrounding surface. */
export function AppTitle({ app, compact = false, as: Title = 'h1', className }: AppTitleProps) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3', className)}>
      {app.logo && <img src={app.logo} alt="" className="h-8 w-auto max-w-32 shrink-0 object-contain" />}
      <div className="min-w-0">
        <Title className="truncate text-base leading-tight font-semibold">{app.title}</Title>
        {!compact && app.subtitle && <p className="truncate text-xs opacity-80">{app.subtitle}</p>}
      </div>
    </div>
  );
}

export interface AppHeaderProps {
  app: AppInfo;
  /** Content aligned to the end of the header (widget launchers...). */
  children?: ReactNode;
  /** App-wide buttons shown last (`slots.appActions`). */
  actions?: ReactNode;
}

/** Full-width top header. */
export function AppHeader({ app, children, actions }: AppHeaderProps) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 bg-header px-4 text-header-foreground shadow-sm">
      <AppTitle app={app} className="flex-1" />
      {children}
      {actions}
    </header>
  );
}
