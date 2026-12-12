import type { SearchWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppConfig, useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage, isAbortError } from '@/lib/async';
import { cn } from '@/lib/utils';
import { createSearchProvider } from './providers/providers';
import type { SearchResult } from './providers/types';

interface ResultGroup {
  title: string;
  results: SearchResult[];
  error?: string;
}

const DEBOUNCE_MS = 350;

export default function SearchWidget({ config, instance }: WidgetProps<SearchWidgetConfig>) {
  const appConfig = useAppConfig();
  const map = useMap();
  const { t } = useWidgetTranslation();
  const providers = useMemo(
    () => config.sources.map((source) => createSearchProvider(source, appConfig, t)),
    [config.sources, appConfig, t],
  );
  const [text, setText] = useState('');
  const [groups, setGroups] = useState<ResultGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const isControl = instance.placement.type === 'map-control';
  const query = text.trim();

  useEffect(() => {
    if (query.length < config.minChars) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      const settled = await Promise.allSettled(
        providers.map((provider) => provider.search(query, controller.signal)),
      );
      if (controller.signal.aborted) return;
      setGroups(
        settled.map((result, index) => ({
          title: providers[index]!.title,
          results: result.status === 'fulfilled' ? result.value : [],
          ...(result.status === 'rejected' && !isAbortError(result.reason)
            ? { error: errorMessage(result.reason) }
            : {}),
        })),
      );
      setLoading(false);
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, providers, config.minChars]);

  useEffect(() => () => void markerRef.current?.remove(), []);

  const select = (result: SearchResult): void => {
    if (result.bounds && (result.bounds[0] !== result.bounds[2] || result.bounds[1] !== result.bounds[3])) {
      map.fitBounds(result.bounds, { padding: 48, maxZoom: config.resultZoom });
    } else {
      map.flyTo({ center: result.center, zoom: config.resultZoom });
    }
    markerRef.current?.remove();
    markerRef.current = new maplibregl.Marker().setLngLat(result.center).addTo(map);
    setText(result.label);
    setGroups([]);
  };

  const clear = (): void => {
    setText('');
    setGroups([]);
    markerRef.current?.remove();
    markerRef.current = null;
  };

  const visibleGroups =
    query.length >= config.minChars ? groups.filter((group) => group.results.length > 0 || group.error) : [];
  const showEmpty =
    !loading && query.length >= config.minChars && groups.length > 0 && visibleGroups.length === 0;

  return (
    <div className={cn('relative', isControl ? 'w-64 max-w-[calc(100vw-9rem)]' : 'w-full')}>
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={config.placeholder}
          aria-label={instance.title ?? t('title')}
          className={cn(
            'pr-9 pl-8 [&::-webkit-search-cancel-button]:hidden',
            // On the map: opaque in dark mode too, like the other map controls.
            isControl && 'h-9 bg-background shadow-md dark:border-border dark:bg-background',
          )}
        />
        <div className="absolute top-1/2 right-1 -translate-y-1/2">
          {loading ? (
            <LoaderCircleIcon className="mr-1.5 size-4 animate-spin text-muted-foreground" />
          ) : (
            text && (
              <Button variant="ghost" size="icon" className="size-7" aria-label={t('clear')} onClick={clear}>
                <XIcon />
              </Button>
            )
          )}
        </div>
      </div>
      {(visibleGroups.length > 0 || showEmpty) && (
        <div
          className={cn(
            'mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover text-popover-foreground',
            isControl && 'absolute inset-x-0 z-10 shadow-lg',
          )}
        >
          {showEmpty && <p className="p-3 text-sm text-muted-foreground">{t('noResults')}</p>}
          {visibleGroups.map((group) => (
            <section key={group.title} className="py-1">
              {config.sources.length > 1 && (
                <h3 className="px-3 py-1 text-xs font-medium text-muted-foreground">{group.title}</h3>
              )}
              {group.error && <p className="px-3 py-1 text-xs text-destructive">{group.error}</p>}
              <ul>
                {group.results.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      onClick={() => select(result)}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none"
                    >
                      <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                      <span>{result.label}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
