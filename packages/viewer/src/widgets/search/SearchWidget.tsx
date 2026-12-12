import type { Bounds, SearchWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useAppConfig, useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { showPopup } from '@/core/popup/show-popup';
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

function mapBounds(map: maplibregl.Map): Bounds {
  const bounds = map.getBounds();
  return [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
}

/**
 * Finds addresses, places and features as the user types, like WAB's Search
 * widget: every source at once, or one picked from the menu at the left of
 * the box. Choosing a result zooms to it and, for a feature, opens its popup.
 */
export default function SearchWidget({ config, instance }: WidgetProps<SearchWidgetConfig>) {
  const appConfig = useAppConfig();
  const map = useMap();
  const { t } = useWidgetTranslation();
  const providers = useMemo(
    () => config.sources.map((source) => createSearchProvider(source, appConfig, t)),
    [config.sources, appConfig, t],
  );
  // Index of the source searched alone, or `null` for every source.
  const [picked, setPicked] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [groups, setGroups] = useState<ResultGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const markerRef = useRef<maplibregl.Marker | null>(null);
  // Label of the result just picked: shown in the box, but not searched again.
  const pickedLabel = useRef<string | null>(null);
  const isControl = instance.placement.type === 'map-control';
  const query = text.trim();
  const pickedProvider = picked !== null ? providers[picked] : undefined;
  const active = useMemo(() => (pickedProvider ? [pickedProvider] : providers), [pickedProvider, providers]);
  const showPicker = config.sourcePicker && providers.length > 1;
  const placeholder = pickedProvider
    ? (pickedProvider.placeholder ?? t('searchIn', { title: pickedProvider.title }))
    : config.placeholder;

  useEffect(() => {
    if (query.length < config.minChars || query === pickedLabel.current) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      const request = { text: query, signal: controller.signal, mapBounds: mapBounds(map) };
      const settled = await Promise.allSettled(active.map((provider) => provider.search(request)));
      if (controller.signal.aborted) return;
      setGroups(
        settled.map((result, index) => ({
          title: active[index]!.title,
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
      // A search cut short by a new one, or by a shorter text, must not leave the spinner on.
      setLoading(false);
    };
  }, [query, active, config.minChars, map]);

  useEffect(() => () => void markerRef.current?.remove(), []);

  const select = (result: SearchResult): void => {
    const zoom = result.zoom ?? config.resultZoom;
    if (result.bounds && (result.bounds[0] !== result.bounds[2] || result.bounds[1] !== result.bounds[3])) {
      map.fitBounds(result.bounds, { padding: 48, maxZoom: zoom });
    } else {
      map.flyTo({ center: result.center, zoom });
    }
    markerRef.current?.remove();
    markerRef.current = new maplibregl.Marker().setLngLat(result.center).addTo(map);
    if (config.showPopup && result.feature) {
      // After the camera settles, so the popup is not hidden by the move.
      const feature = result.feature;
      map.once('moveend', () => showPopup(map, { lngLat: result.center, features: [feature] }));
    }
    pickedLabel.current = result.label.trim();
    setText(result.label);
    setGroups([]);
  };

  const clear = (): void => {
    setText('');
    setGroups([]);
    markerRef.current?.remove();
    markerRef.current = null;
  };

  const pick = (index: number | null): void => {
    setPicked(index);
    setGroups([]);
  };

  const visibleGroups =
    query.length >= config.minChars ? groups.filter((group) => group.results.length > 0 || group.error) : [];
  const showEmpty =
    !loading && query.length >= config.minChars && groups.length > 0 && visibleGroups.length === 0;

  return (
    <div className={cn('relative', isControl ? 'w-72 max-w-[calc(100vw-9rem)]' : 'w-full')}>
      <div
        className={cn(
          'flex h-9 items-center rounded-md border border-input bg-transparent shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50',
          // On the map: opaque in dark mode too, like the other map controls.
          isControl && 'bg-background shadow-md dark:border-border dark:bg-background',
        )}
      >
        {showPicker ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="h-full max-w-28 shrink-0 gap-1 rounded-r-none border-r px-2 text-xs font-medium"
                aria-label={t('pickSource')}
              >
                <span className="truncate">{pickedProvider?.title ?? t('allSources')}</span>
                <ChevronDownIcon className="size-3.5 shrink-0 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuItem onSelect={() => pick(null)}>
                <CheckIcon className={cn(picked !== null && 'invisible')} />
                {t('allSources')}
              </DropdownMenuItem>
              {providers.map((provider, index) => (
                <DropdownMenuItem key={index} onSelect={() => pick(index)}>
                  <CheckIcon className={cn(picked !== index && 'invisible')} />
                  {provider.title}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <SearchIcon className="ml-2.5 size-4 shrink-0 text-muted-foreground" />
        )}
        <Input
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={placeholder}
          aria-label={instance.title ?? t('title')}
          className="h-full min-w-0 flex-1 border-0 bg-transparent px-2 shadow-none focus-visible:ring-0 dark:bg-transparent [&::-webkit-search-cancel-button]:hidden"
        />
        <div className="flex shrink-0 items-center pr-1">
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
              {active.length > 1 && (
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
