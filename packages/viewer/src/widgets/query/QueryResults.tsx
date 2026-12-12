import { DownloadIcon, FocusIcon, SearchXIcon, TriangleAlertIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useWidgetTranslation } from '@/core/i18n';
import { cn } from '@/lib/utils';
import type { ResultItem } from './result-items';

const PAGE_SIZE = 100;

export interface QueryResultsProps {
  items: readonly ResultItem[];
  truncated: boolean;
  focusedKey: string | null;
  onFocus: (item: ResultItem) => void;
  onZoomToAll: () => void;
  onExport: (() => void) | null;
}

export function QueryResults({
  items,
  truncated,
  focusedKey,
  onFocus,
  onZoomToAll,
  onExport,
}: QueryResultsProps) {
  const { t, locale } = useWidgetTranslation();
  const [shown, setShown] = useState(PAGE_SIZE);

  if (items.length === 0) {
    return (
      <div
        className="flex flex-col items-center gap-2 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground"
        role="status"
      >
        <SearchXIcon className="size-6 opacity-60" aria-hidden="true" />
        {t('results.empty')}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <p className="mr-auto text-sm font-medium tabular-nums" role="status">
          {t('results.count', { count: items.length, formatted: items.length.toLocaleString(locale) })}
        </p>
        <Button variant="ghost" size="sm" onClick={onZoomToAll}>
          <FocusIcon /> {t('results.zoomToAll')}
        </Button>
        {onExport && (
          <Button variant="outline" size="sm" onClick={onExport}>
            <DownloadIcon /> {t('results.exportCsv')}
          </Button>
        )}
      </div>
      {truncated && (
        <p className="flex items-start gap-2 rounded-md bg-muted/60 p-2 text-xs text-muted-foreground">
          <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
          {t('results.truncated')}
        </p>
      )}
      <ol className="space-y-1.5" aria-label={t('results.label')}>
        {items.slice(0, shown).map((item, index) => {
          const focused = item.key === focusedKey;
          return (
            <li key={item.key}>
              <button
                type="button"
                aria-current={focused || undefined}
                onClick={() => onFocus(item)}
                className={cn(
                  'group flex w-full items-start gap-3 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
                  'hover:border-primary/50 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  focused && 'border-primary bg-primary/5',
                )}
              >
                <span
                  className={cn(
                    'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[0.65rem] font-semibold text-muted-foreground tabular-nums',
                    focused && 'bg-primary text-primary-foreground',
                  )}
                  aria-hidden="true"
                >
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.title}</span>
                  {item.details.length > 0 && (
                    <dl className="mt-0.5 grid grid-cols-[auto_1fr] gap-x-2 text-xs text-muted-foreground">
                      {item.details.map((detail) => (
                        <div key={detail.label} className="contents">
                          <dt>{detail.label}</dt>
                          <dd className="truncate text-foreground/80">{detail.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      {shown < items.length && (
        <Button
          variant="ghost"
          size="sm"
          className="w-full"
          onClick={() => setShown((value) => value + PAGE_SIZE)}
        >
          {t('results.showMore', {
            count: items.length - shown,
            formatted: (items.length - shown).toLocaleString(locale),
          })}
        </Button>
      )}
    </div>
  );
}
