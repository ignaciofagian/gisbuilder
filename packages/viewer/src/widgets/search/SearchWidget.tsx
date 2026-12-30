import type { Bounds, SearchWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import { CheckIcon, ChevronDownIcon, LoaderCircleIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react';
import * as maplibregl from 'maplibre-gl';
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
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
  // Text the results are for: they stay on screen until those of a newer text arrive.
  const [searched, setSearched] = useState('');
  const [loading, setLoading] = useState(false);
  // Result highlighted with the arrow keys, as an index into every visible result.
  const [activeIndex, setActiveIndex] = useState(-1);
  const listId = useId();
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
      setActiveIndex(-1);
      setSearched(query);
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
    setActiveIndex(-1);
  };

  const changeText = (value: string): void => {
    setText(value);
    setActiveIndex(-1);
    pickedLabel.current = null;
  };

  const clear = (): void => {
    changeText('');
    setGroups([]);
    markerRef.current?.remove();
    markerRef.current = null;
  };

  const pick = (index: number | null): void => {
    setPicked(index);
    setGroups([]);
    setActiveIndex(-1);
  };

  const visibleGroups =
    query.length >= config.minChars ? groups.filter((group) => group.results.length > 0 || group.error) : [];
  const showEmpty =
    !loading && query.length >= config.minChars && groups.length > 0 && visibleGroups.length === 0;
  const results = visibleGroups.flatMap((group) => group.results);
  const optionId = (index: number): string => `${listId}-${index}`;
  const open = results.length > 0;

  // Arrow keys move through the results, Enter picks the highlighted one (or the first), Escape closes the list.
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!open) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex((index) =>
        index < 0 && step < 0 ? results.length - 1 : (index + step + results.length) % results.length,
      );
    } else if (event.key === 'Enter') {
      // The first result only counts when it answers what is written now.
      const result = results[activeIndex] ?? (searched === query ? results[0] : undefined);
      if (!result) return;
      event.preventDefault();
      select(result);
    } else if (event.key === 'Escape' && (open || showEmpty)) {
      event.preventDefault();
      event.stopPropagation();
      setGroups([]);
      setActiveIndex(-1);
    }
  };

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
          onChange={(event) => changeText(event.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? optionId(activeIndex) : undefined}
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
          id={listId}
          role={open ? 'listbox' : undefined}
          aria-label={open ? (instance.title ?? t('title')) : undefined}
          className={cn(
            'mt-1 max-h-80 overflow-y-auto rounded-md border bg-popover text-popover-foreground',
            isControl && 'absolute inset-x-0 z-10 shadow-lg',
          )}
        >
          {showEmpty && <p className="p-3 text-sm text-muted-foreground">{t('noResults')}</p>}
          {visibleGroups.map((group, groupIndex) => {
            const first = visibleGroups
              .slice(0, groupIndex)
              .reduce((count, previous) => count + previous.results.length, 0);
            const headingId = `${listId}-group-${groupIndex}`;
            return (
              <section
                key={group.title}
                role={open ? 'group' : undefined}
                aria-labelledby={open && active.length > 1 ? headingId : undefined}
                className="py-1"
              >
                {active.length > 1 && (
                  <h3 id={headingId} className="px-3 py-1 text-xs font-medium text-muted-foreground">
                    {group.title}
                  </h3>
                )}
                {group.error && <p className="px-3 py-1 text-xs text-destructive">{group.error}</p>}
                <ul role="presentation">
                  {group.results.map((result, resultIndex) => {
                    const index = first + resultIndex;
                    const highlighted = index === activeIndex;
                    return (
                      // Options of the combobox: the input keeps the focus and handles the keys (ARIA combobox pattern).
                      <li
                        key={result.id}
                        id={optionId(index)}
                        role="option"
                        aria-selected={highlighted}
                        onClick={() => select(result)}
                        onMouseMove={() => setActiveIndex(index)}
                        // Keeps the focus in the input, so typing can go on after a click.
                        onMouseDown={(event) => event.preventDefault()}
                        className={cn(
                          'flex w-full cursor-pointer items-start gap-2 px-3 py-2 text-left text-sm',
                          highlighted && 'bg-accent text-accent-foreground',
                        )}
                      >
                        <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                        <span>{result.label}</span>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
