import type { DistanceUnit } from '@ignaciofagian/gisbuilder-config';
import type { Position } from 'geojson';
import { NavigationIcon, SearchXIcon, TriangleAlertIcon } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { useWidgetTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import { directionsUrl, formatDistance } from './distance';
import type { LayerResults, NearbyResult } from './nearby';

export interface NearMeResultsProps {
  groups: readonly LayerResults[];
  unit: DistanceUnit;
  /** Searched location, the start of directions. */
  origin: Position;
  showCounts: boolean;
  showEmptyLayers: boolean;
  directions: boolean;
  noResultsMessage: string | undefined;
  focusedKey: string | null;
  onFocus: (groupKey: string, result: NearbyResult) => void;
}

/** Features found near the location, grouped by layer and sorted by distance. */
export function NearMeResults({
  groups,
  unit,
  origin,
  showCounts,
  showEmptyLayers,
  directions,
  noResultsMessage,
  focusedKey,
  onFocus,
}: NearMeResultsProps) {
  const { t, locale } = useWidgetTranslation();
  const found = groups.some((group) => group.results.length > 0);
  const visible = groups.filter((group) => group.error || group.results.length > 0 || showEmptyLayers);

  return (
    <div className="space-y-4">
      {!found && (
        <div
          className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground"
          role="status"
        >
          <SearchXIcon className="size-6 opacity-60" aria-hidden="true" />
          {noResultsMessage ?? t('noResults')}
        </div>
      )}
      {visible.map((group) => (
        <section key={group.key} className="space-y-1.5" aria-label={group.title}>
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <span className="min-w-0 truncate">{group.title}</span>
            {showCounts && !group.error && (
              <Badge variant="secondary" className="tabular-nums">
                {group.total.toLocaleString(locale)}
              </Badge>
            )}
          </h3>
          {group.error && (
            <p role="alert" className="flex items-start gap-2 text-xs text-destructive">
              <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
              {t('layerFailed', { message: group.error })}
            </p>
          )}
          {(group.truncated || group.total > group.results.length) && (
            <p className="text-xs text-muted-foreground">
              {group.truncated
                ? t('truncated')
                : t('limited', {
                    count: group.results.length,
                    total: group.total.toLocaleString(locale),
                  })}
            </p>
          )}
          <ol className="space-y-1">
            {group.results.map((result) => {
              const key = `${group.key}:${result.key}`;
              const focused = key === focusedKey;
              return (
                <li key={key} className="flex items-stretch gap-1">
                  <button
                    type="button"
                    aria-current={focused || undefined}
                    onClick={() => onFocus(group.key, result)}
                    className={cn(
                      'flex min-w-0 flex-1 items-baseline gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                      'hover:border-primary/50 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                      focused && 'border-primary bg-primary/5',
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">{result.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                      {formatDistance(result.distance, unit, locale)}
                    </span>
                  </button>
                  {directions && (
                    <a
                      href={directionsUrl(origin, result.position)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={t('directionsTo', { title: result.title })}
                      title={t('directions')}
                      className="flex w-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <NavigationIcon className="size-4" aria-hidden="true" />
                    </a>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}
