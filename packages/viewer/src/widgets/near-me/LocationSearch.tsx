import type { Bounds, LngLat, SearchSource } from '@ignaciofagian/gisbuilder-config';
import { LoaderCircleIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAppConfig, useMap } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { errorMessage, isAbortError } from '@/lib/async';
import { createSearchProvider } from '../search/providers/providers';
import type { SearchResult } from '../search/providers/types';

const DEBOUNCE_MS = 350;
const MIN_CHARS = 3;

export interface PickedLocation {
  lngLat: LngLat;
  label: string;
}

/**
 * Address and place search of the Near Me widget, over the same sources as
 * the Search widget. Picking a suggestion sets the searched location.
 */
export function LocationSearch({
  sources,
  label,
  onPick,
}: {
  sources: readonly SearchSource[];
  /** Initial text of the box (the picked location). Remount with a new `key` to replace it. */
  label: string;
  onPick: (location: PickedLocation | null) => void;
}) {
  const appConfig = useAppConfig();
  const map = useMap();
  const { t } = useWidgetTranslation();
  const providers = useMemo(
    () => sources.map((source) => createSearchProvider(source, appConfig, t)),
    [sources, appConfig, t],
  );
  const [text, setText] = useState(label);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  // Text the current results were found for.
  const [searched, setSearched] = useState<string | null>(null);
  const query = text.trim();

  useEffect(() => {
    if (!open || query.length < MIN_CHARS || providers.length === 0) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      const bounds = map.getBounds();
      const mapBounds: Bounds = [bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()];
      const settled = await Promise.allSettled(
        providers.map((provider) => provider.search({ text: query, signal: controller.signal, mapBounds })),
      );
      if (controller.signal.aborted) return;
      setResults(settled.flatMap((result) => (result.status === 'fulfilled' ? result.value : [])));
      const failure = settled.find(
        (result): result is PromiseRejectedResult =>
          result.status === 'rejected' && !isAbortError(result.reason),
      );
      setError(failure ? errorMessage(failure.reason) : null);
      setSearched(query);
      setSearched(query);
      setLoading(false);
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
      setLoading(false);
    };
  }, [open, query, providers, map]);

  const pick = (result: SearchResult): void => {
    setOpen(false);
    setResults([]);
    onPick({ lngLat: result.center, label: result.label });
  };

  const clear = (): void => {
    setText('');
    setResults([]);
    setOpen(false);
    onPick(null);
  };

  const showList = open && query.length >= MIN_CHARS && searched === query;
  return (
    <div className="relative">
      <div className="flex h-9 items-center rounded-md border border-input shadow-xs focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
        <SearchIcon className="ml-2.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpen(true);
          }}
          placeholder={t('searchPlaceholder')}
          aria-label={t('searchPlaceholder')}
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
      {showList && (results.length > 0 || error) && (
        <ul className="mt-1 max-h-64 overflow-y-auto rounded-md border bg-popover py-1 text-popover-foreground">
          {error && <li className="px-3 py-1 text-xs text-destructive">{error}</li>}
          {results.map((result) => (
            <li key={result.id}>
              <button
                type="button"
                onClick={() => pick(result)}
                className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:outline-none"
              >
                <MapPinIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>{result.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {showList && results.length === 0 && !error && (
        <p className="mt-1 px-1 text-xs text-muted-foreground">{t('noPlaces')}</p>
      )}
    </div>
  );
}
