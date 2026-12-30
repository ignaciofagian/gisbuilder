import type { AttributeTableWidgetConfig } from '@ignaciofagian/gisbuilder-config';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  SearchIcon,
  TableIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLayers, useMap, useRuntimeLayerIds, useViewerStore } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import { useRuntimeWhere } from '@/core/layers/use-runtime-where';
import { useMapExtent } from '@/core/map/use-map-extent';
import type { WidgetProps } from '@/core/widgets/types';
import { errorMessage, isAbortError } from '@/lib/async';
import { fitMapToBounds } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { downloadCsv, toCsv } from '@/lib/table/csv';
import { DataGrid } from './DataGrid';
import { boxesIntersect, type LoadedTable, type TableRow } from './load-features';
import { PAGE_SIZE, queryAllRows, type ColumnSort } from './server-pages';
import { listTableTargets, vectorSourceLayers, type TableTarget } from './table-targets';
import { useFeatureHighlight } from './use-feature-highlight';
import { useServerPage, useTableData } from './use-table-data';

/** Data sets the table can show, top-most layers first. */
function useTableTargets(config: AttributeTableWidgetConfig): TableTarget[] {
  const map = useMap();
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  const sublayers = useViewerStore((state) => state.sublayers);
  // Vector tile layers know their source layers once they are on the map.
  const statuses = useViewerStore((state) => state.layers);
  return useMemo(() => {
    void statuses;
    const shown = [...layers]
      .reverse()
      .filter((layer) => (runtimeIds.includes(layer.id) ? config.includeRuntimeLayers : layer.listed))
      .filter(
        (layer) => !config.layerIds || runtimeIds.includes(layer.id) || config.layerIds.includes(layer.id),
      );
    return listTableTargets({
      layers: shown,
      sublayers,
      sourceLayers: (layer) => vectorSourceLayers(map, layer).map((entry) => entry.sourceLayer),
    });
  }, [map, layers, runtimeIds, sublayers, statuses, config.includeRuntimeLayers, config.layerIds]);
}

export default function AttributeTableWidget({ config, instance }: WidgetProps<AttributeTableWidgetConfig>) {
  const map = useMap();
  const { t, locale } = useWidgetTranslation();
  const targets = useTableTargets(config);
  const [chosenKey, setChosenKey] = useState<string | null>(null);
  const target = targets.find((candidate) => candidate.key === chosenKey) ?? targets[0];

  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [byExtent, setByExtent] = useState(config.filterByExtent);
  const [selected, setSelected] = useState<{ key: string; index: number } | null>(null);
  const [visibleRows, setVisibleRows] = useState<readonly TableRow[]>([]);
  const [pageAt, setPageAt] = useState({ key: '', page: 0 });
  const [sort, setSort] = useState<ColumnSort | null>(null);
  const ids = { layer: useId(), search: useId(), extent: useId() };

  const runtimeWhere = useRuntimeWhere(
    target?.layer,
    target?.kind === 'arcgis' ? target.sublayerId : undefined,
  );
  const { state, reload } = useTableData(target, config.maxFeatures, runtimeWhere);
  const data = state.status === 'ready' ? state.data : undefined;
  const paged = data?.mode === 'paged';
  const extent = useMapExtent(byExtent);
  // Back to the first page whenever what the pages list changes.
  const pagingKey = JSON.stringify([target?.key, runtimeWhere, sort, deferredSearch, extent]);
  const page = pageAt.key === pagingKey ? pageAt.page : 0;
  const setPage = (update: (value: number) => number): void =>
    setPageAt({ key: pagingKey, page: update(page) });
  const pageState = useServerPage(data, { page, sort, search: deferredSearch, extent });
  const table: LoadedTable | null =
    data?.mode === 'all'
      ? data.table
      : pageState.status === 'ready'
        ? pageState.page.table
        : pageState.status === 'loading'
          ? (pageState.previous?.table ?? null)
          : null;
  const pageTotal =
    pageState.status === 'ready'
      ? pageState.page.total
      : (pageState.status === 'loading' && pageState.previous?.total) || 0;

  const { highlight } = useFeatureHighlight(`attribute-table-${instance.id}`);
  // Rows are identified per target, and per page for paged tables.
  const selectionKey = target ? `${target.key}#${runtimeWhere ?? ''}#${paged ? page : 0}` : '';
  const selectedIndex = selected && selected.key === selectionKey ? selected.index : null;

  const rows = useMemo(() => {
    if (!table) return [];
    if (!extent || paged) return table.rows;
    return table.rows.filter((row) => {
      const box = table.bounds[row.index];
      return box ? boxesIntersect(box, extent) : false;
    });
  }, [table, extent, paged]);

  // Keep the highlight in sync with the selection (and clear it when the layer changes).
  useEffect(() => {
    const feature = table && selectedIndex !== null ? table.features[selectedIndex] : undefined;
    highlight(feature ?? null);
  }, [table, selectedIndex, highlight]);
  useEffect(() => () => highlight(null), [highlight]);

  const handleSelect = useCallback(
    (row: TableRow) => {
      if (!table) return;
      setSelected({ key: selectionKey, index: row.index });
      const box = table.bounds[row.index];
      if (box)
        fitMapToBounds(map, box, { pointZoom: config.pointZoom, maxZoom: Math.max(config.pointZoom, 17) });
    },
    [table, selectionKey, map, config.pointZoom],
  );

  // Rows read so far while every page is exported; `null` when no export is running.
  const [exported, setExported] = useState<number | null>(null);
  const exportRequest = useRef<AbortController | null>(null);
  useEffect(() => () => exportRequest.current?.abort(), []);

  const exportCsv = async (): Promise<void> => {
    if (!table || !target) return;
    const fileName = `${target.key.replace(/[^\w-]+/g, '_')}.csv`;
    if (data?.mode !== 'paged') {
      downloadCsv(
        toCsv(
          table.columns,
          visibleRows.map((row) => row.values),
        ),
        fileName,
      );
      return;
    }
    const request = new AbortController();
    exportRequest.current = request;
    setExported(0);
    try {
      const all = await queryAllRows(data.source, { sort, search, extent }, request.signal, setExported);
      downloadCsv(toCsv(data.source.columns, all), fileName);
    } catch (reason) {
      if (!isAbortError(reason)) toast.error(t('exportFailed'), { description: errorMessage(reason) });
    }
    setExported(null);
  };

  if (targets.length === 0) {
    return (
      <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <TableIcon className="size-6 opacity-50" aria-hidden="true" />
        {t('empty')}
      </div>
    );
  }

  const total = table?.rows.length ?? 0;
  const filtered = search !== '' || extent !== null;
  const rowsText = paged
    ? t('rowCount.page', {
        first: (page * PAGE_SIZE + (pageTotal > 0 ? 1 : 0)).toLocaleString(locale),
        last: Math.min((page + 1) * PAGE_SIZE, pageTotal).toLocaleString(locale),
        total: pageTotal.toLocaleString(locale),
      })
    : filtered
      ? t('rowCount.filtered', {
          visible: visibleRows.length.toLocaleString(locale),
          total: total.toLocaleString(locale),
        })
      : t('featureCount', { count: total, formatted: total.toLocaleString(locale) });
  const countText = !table
    ? ''
    : table.partial
      ? t('rowCount.partial', { text: rowsText })
      : table.truncated
        ? t('rowCount.limitReached', { text: rowsText })
        : rowsText;
  const pageCount = Math.max(1, Math.ceil(pageTotal / PAGE_SIZE));
  const loading =
    state.status === 'loading' ||
    state.status === 'idle' ||
    (paged && !table && pageState.status === 'loading');
  const error =
    state.status === 'error' ? state.error : paged && pageState.status === 'error' ? pageState.error : null;

  return (
    <div
      className={cn(
        'flex min-h-0 flex-col gap-2',
        instance.placement.type === 'dock' ? 'h-full min-h-48' : 'h-[min(70vh,36rem)]',
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <Label htmlFor={ids.layer} className="sr-only">
          {t('toolbar.layer')}
        </Label>
        <Select
          value={target?.key ?? ''}
          onValueChange={(value) => {
            setChosenKey(value);
            setSelected(null);
            setSort(null);
          }}
        >
          <SelectTrigger id={ids.layer} size="sm" className="w-60 max-w-full">
            <TableIcon className="text-muted-foreground" aria-hidden="true" />
            <SelectValue placeholder={t('toolbar.chooseLayer')} />
          </SelectTrigger>
          <SelectContent>
            {targets.map((candidate) => (
              <SelectItem key={candidate.key} value={candidate.key}>
                {candidate.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative w-56 max-w-full">
          <Label htmlFor={ids.search} className="sr-only">
            {t('toolbar.search')}
          </Label>
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            id={ids.search}
            type="search"
            placeholder={t('toolbar.search')}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="h-8 pr-8 pl-8"
          />
          {search && (
            <button
              type="button"
              aria-label={t('toolbar.clearSearch')}
              onClick={() => setSearch('')}
              className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <XIcon className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 px-1">
          <Switch id={ids.extent} checked={byExtent} onCheckedChange={setByExtent} size="sm" />
          <Label htmlFor={ids.extent} className="text-xs font-normal whitespace-nowrap">
            {t('toolbar.extentOnly')}
          </Label>
        </div>

        <p
          className="ml-auto text-xs whitespace-nowrap text-muted-foreground tabular-nums"
          aria-live="polite"
        >
          {countText}
        </p>

        {paged && (
          <div className="flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('toolbar.previousPage')}
              disabled={page === 0}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
            >
              <ChevronLeftIcon />
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              {t('toolbar.pageOf', { page: page + 1, count: pageCount })}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('toolbar.nextPage')}
              disabled={page + 1 >= pageCount}
              onClick={() => setPage((value) => value + 1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        )}

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('toolbar.reload')}
              onClick={reload}
              disabled={state.status === 'loading'}
            >
              <RefreshCwIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{t('toolbar.reloadFeatures')}</TooltipContent>
        </Tooltip>
        {exported === null ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => void exportCsv()}
            disabled={!table || visibleRows.length === 0}
          >
            <DownloadIcon /> CSV
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            className="tabular-nums"
            aria-label={t('toolbar.cancelExport')}
            onClick={() => exportRequest.current?.abort()}
          >
            <LoaderCircleIcon className="animate-spin" /> {exported.toLocaleString(locale)}
            <XIcon />
          </Button>
        )}
      </div>

      {error ? (
        <div
          role="alert"
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-destructive/40 p-4 text-sm text-destructive"
        >
          <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </div>
      ) : loading || !table ? (
        <div
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
          {t('loading')}
        </div>
      ) : (
        <DataGrid
          key={target?.key}
          columns={table.columns}
          rows={rows}
          globalFilter={paged ? '' : search}
          locale={locale}
          selectedIndex={selectedIndex}
          onSelect={handleSelect}
          onVisibleRowsChange={setVisibleRows}
          label={target ? t('grid.label', { title: target.title }) : t('grid.labelNoLayer')}
          {...(paged
            ? { serverSort: { sort, onSortChange: setSort }, rowNumberOffset: page * PAGE_SIZE }
            : {})}
        />
      )}
    </div>
  );
}
