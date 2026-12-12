import type { AttributeTableWidgetConfig, Layer } from '@ignaciofagian/gisbuilder-config';
import {
  DownloadIcon,
  LoaderCircleIcon,
  RefreshCwIcon,
  SearchIcon,
  TableIcon,
  TriangleAlertIcon,
  XIcon,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useLayers, useMap, useRuntimeLayerIds } from '@/core/context';
import { useWidgetTranslation } from '@/core/i18n';
import type { WidgetProps } from '@/core/widgets/types';
import { fitMapToBounds, type BoundingBox } from '@/lib/geometry';
import { cn } from '@/lib/utils';
import { downloadCsv, toCsv } from './csv-export';
import { DataGrid } from './DataGrid';
import { boxesIntersect, isTableLayer, type TableRow } from './load-features';
import { useFeatureHighlight } from './use-feature-highlight';
import { useTableData } from './use-table-data';

/** Vector layers the table can show, top-most first. */
function useTableLayers(config: AttributeTableWidgetConfig): Layer[] {
  const layers = useLayers();
  const runtimeIds = useRuntimeLayerIds();
  return useMemo(
    () =>
      [...layers]
        .reverse()
        .filter(isTableLayer)
        .filter((layer) => (runtimeIds.includes(layer.id) ? config.includeRuntimeLayers : layer.listed))
        .filter(
          (layer) => !config.layerIds || runtimeIds.includes(layer.id) || config.layerIds.includes(layer.id),
        ),
    [layers, runtimeIds, config.includeRuntimeLayers, config.layerIds],
  );
}

/** The visible map extent, updated after every move while `enabled`. */
function useMapExtent(enabled: boolean): BoundingBox | null {
  const map = useMap();
  const [extent, setExtent] = useState<BoundingBox | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const update = (): void => {
      const bounds = map.getBounds();
      setExtent([bounds.getWest(), bounds.getSouth(), bounds.getEast(), bounds.getNorth()]);
    };
    update();
    map.on('moveend', update);
    return () => {
      map.off('moveend', update);
    };
  }, [map, enabled]);
  return enabled ? extent : null;
}

export default function AttributeTableWidget({ config, instance }: WidgetProps<AttributeTableWidgetConfig>) {
  const map = useMap();
  const { t, locale } = useWidgetTranslation();
  const layers = useTableLayers(config);
  const [chosenId, setChosenId] = useState<string | null>(null);
  const layer = layers.find((candidate) => candidate.id === chosenId) ?? layers[0];

  const [search, setSearch] = useState('');
  const [byExtent, setByExtent] = useState(config.filterByExtent);
  const [selected, setSelected] = useState<{ layerId: string; index: number } | null>(null);
  const [visibleRows, setVisibleRows] = useState<readonly TableRow[]>([]);
  const ids = { layer: useId(), search: useId(), extent: useId() };

  const { state, reload } = useTableData(layer, config.maxFeatures);
  const table = state.status === 'ready' ? state.table : null;
  const extent = useMapExtent(byExtent);
  const { highlight } = useFeatureHighlight(`attribute-table-${instance.id}`);
  const selectedIndex = selected && selected.layerId === layer?.id ? selected.index : null;

  const rows = useMemo(() => {
    if (!table) return [];
    if (!extent) return table.rows;
    return table.rows.filter((row) => {
      const box = table.bounds[row.index];
      return box ? boxesIntersect(box, extent) : false;
    });
  }, [table, extent]);

  // Keep the highlight in sync with the selection (and clear it when the layer changes).
  useEffect(() => {
    const feature = table && selectedIndex !== null ? table.features[selectedIndex] : undefined;
    highlight(feature ?? null);
  }, [table, selectedIndex, highlight]);
  useEffect(() => () => highlight(null), [highlight]);

  const handleSelect = useCallback(
    (row: TableRow) => {
      if (!layer || !table) return;
      setSelected({ layerId: layer.id, index: row.index });
      const box = table.bounds[row.index];
      if (box)
        fitMapToBounds(map, box, { pointZoom: config.pointZoom, maxZoom: Math.max(config.pointZoom, 17) });
    },
    [layer, table, map, config.pointZoom],
  );

  const exportCsv = (): void => {
    if (!table || !layer) return;
    downloadCsv(
      toCsv(
        table.columns,
        visibleRows.map((row) => row.values),
      ),
      `${layer.id}.csv`,
    );
  };

  if (layers.length === 0) {
    return (
      <div className="flex h-full min-h-32 flex-col items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground">
        <TableIcon className="size-6 opacity-50" aria-hidden="true" />
        {t('empty')}
      </div>
    );
  }

  const total = table?.rows.length ?? 0;
  const filtered = search !== '' || extent !== null;
  const rowsText = filtered
    ? t('rowCount.filtered', {
        visible: visibleRows.length.toLocaleString(locale),
        total: total.toLocaleString(locale),
      })
    : t('featureCount', { count: total, formatted: total.toLocaleString(locale) });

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
          value={layer?.id ?? ''}
          onValueChange={(value) => {
            setChosenId(value);
            setSelected(null);
          }}
        >
          <SelectTrigger id={ids.layer} size="sm" className="w-52 max-w-full">
            <TableIcon className="text-muted-foreground" aria-hidden="true" />
            <SelectValue placeholder={t('toolbar.chooseLayer')} />
          </SelectTrigger>
          <SelectContent>
            {layers.map((candidate) => (
              <SelectItem key={candidate.id} value={candidate.id}>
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
          {table ? (table.truncated ? t('rowCount.limitReached', { text: rowsText }) : rowsText) : ''}
        </p>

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
        <Button variant="outline" size="sm" onClick={exportCsv} disabled={!table || visibleRows.length === 0}>
          <DownloadIcon /> CSV
        </Button>
      </div>

      {state.status === 'loading' || state.status === 'idle' ? (
        <div
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border text-sm text-muted-foreground"
          role="status"
        >
          <LoaderCircleIcon className="size-4 animate-spin" aria-hidden="true" />
          {t('loading')}
        </div>
      ) : state.status === 'error' ? (
        <div
          role="alert"
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-destructive/40 p-4 text-sm text-destructive"
        >
          <TriangleAlertIcon className="size-4 shrink-0" aria-hidden="true" />
          {state.error}
        </div>
      ) : (
        <DataGrid
          key={layer?.id}
          columns={state.table.columns}
          rows={rows}
          globalFilter={search}
          locale={locale}
          selectedIndex={selectedIndex}
          onSelect={handleSelect}
          onVisibleRowsChange={setVisibleRows}
          label={layer ? t('grid.label', { title: layer.title }) : t('grid.labelNoLayer')}
        />
      )}
    </div>
  );
}
