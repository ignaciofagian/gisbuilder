import { GlobeIcon, IdCardIcon, LayersIcon, PaletteIcon, PuzzleIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { routeHref, type Section } from '~/router';
import { countByArea } from '~/state/validation';
import { useIssues } from './issues';

/** The builder's sections, in the order a new app is usually set up: content first, then tools and looks. */
export const TABS: readonly { id: Section; label: string; icon: LucideIcon }[] = [
  { id: 'map', label: 'Map', icon: LayersIcon },
  { id: 'basemaps', label: 'Basemaps', icon: GlobeIcon },
  { id: 'widgets', label: 'Widgets', icon: PuzzleIcon },
  { id: 'theme', label: 'Theme', icon: PaletteIcon },
  { id: 'app-info', label: 'App info', icon: IdCardIcon },
];

/** Section navigation. Real links: each section has its own URL (bookmark, back button, open in new tab). */
export function NavRail({ section }: { section: Section }) {
  const counts = countByArea(useIssues());

  return (
    <nav
      aria-label="Builder sections"
      className="flex w-16 shrink-0 flex-col gap-0.5 border-r bg-background p-1.5"
    >
      {TABS.map(({ id, label, icon: Icon }) => {
        const active = id === section;
        return (
          <a
            key={id}
            href={routeHref({ page: 'editor', section: id })}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative flex flex-col items-center gap-1 rounded-md px-1 py-2 text-[10px] font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50',
              active
                ? 'bg-primary/10 text-primary'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground',
            )}
          >
            <Icon className="size-[18px]" />
            {label}
            {counts[id] > 0 && (
              <span
                aria-label={`${counts[id]} to fix`}
                className="absolute top-1 right-2 flex size-4 items-center justify-center rounded-full bg-destructive text-[10px] text-white"
              >
                {counts[id]}
              </span>
            )}
          </a>
        );
      })}
    </nav>
  );
}
