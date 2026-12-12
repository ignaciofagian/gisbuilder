import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  tableFeatures,
  useTable,
  type Row,
} from '@tanstack/react-table';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { useWidgetTranslation } from '@/core/i18n';
import { formatValue } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AttributeColumn, CellValue } from '@/lib/table/columns';
import type { TableRow } from './load-features';
import type { ColumnSort } from './server-pages';

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { basic: sortFn_basic, alphanumeric: sortFn_alphanumeric },
  columnFilteringFeature,
  globalFilteringFeature,
  filteredRowModel: createFilteredRowModel(),
  filterFns: { includesString: filterFn_includesString },
});

const helper = createColumnHelper<typeof features, TableRow>();

type GridRow = Row<typeof features, TableRow>;

const ROW_HEIGHT = 32;
const INDEX_COLUMN_WIDTH = 56;

/** Fixed column width from its label and type: wide enough to scan, narrow enough to fit many. */
function columnWidth(column: AttributeColumn): number {
  const base = column.type === 'string' ? 160 : 120;
  return Math.min(280, Math.max(base, column.label.length * 8 + 40));
}

export interface DataGridProps {
  columns: readonly AttributeColumn[];
  rows: readonly TableRow[];
  globalFilter: string;
  locale: string;
  selectedIndex: number | null;
  onSelect: (row: TableRow) => void;
  /** Receives the rows after filtering and sorting, e.g. for exporting. */
  onVisibleRowsChange: (rows: readonly TableRow[]) => void;
  /** Accessible name of the table. */
  label: string;
  /**
   * Sorting done by the server (paged tables): headers report the order
   * instead of sorting the rows, which arrive sorted.
   */
  serverSort?: { sort: ColumnSort | null; onSortChange: (sort: ColumnSort | null) => void };
  /** Number of rows before the first one (paged tables), for the row numbers. */
  rowNumberOffset?: number;
}

function nextSort(current: ColumnSort | null, key: string): ColumnSort | null {
  if (current?.key !== key) return { key, desc: false };
  return current.desc ? null : { key, desc: true };
}

/** Sortable, searchable, virtualized attribute grid. */
export function DataGrid({
  columns,
  rows,
  globalFilter,
  locale,
  selectedIndex,
  onSelect,
  onVisibleRowsChange,
  label,
  serverSort,
  rowNumberOffset = 0,
}: DataGridProps) {
  const { t } = useWidgetTranslation();
  const columnDefs = useMemo(
    () =>
      helper.columns(
        columns.map((column) =>
          helper.accessor((row: TableRow): CellValue => row.values[column.key], {
            id: column.key,
            header: column.label,
            sortFn: column.type === 'string' ? 'alphanumeric' : 'basic',
            sortUndefined: 'last',
          }),
        ),
      ),
    [columns],
  );
  const data = useMemo(() => [...rows], [rows]);
  const byKey = useMemo(() => new Map(columns.map((column) => [column.key, column])), [columns]);

  const table = useTable({
    features,
    columns: columnDefs,
    data,
    getRowId: (row) => String(row.index),
    globalFilterFn: 'includesString',
    getColumnCanGlobalFilter: () => true,
    state: { globalFilter },
  });

  const visibleRows = table.getRowModel().rows;
  useEffect(
    () => onVisibleRowsChange(visibleRows.map((row) => row.original)),
    [visibleRows, onVisibleRowsChange],
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: visibleRows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_HEIGHT,
    getItemKey: (index) => visibleRows[index]?.id ?? index,
    overscan: 12,
  });

  const totalWidth = INDEX_COLUMN_WIDTH + columns.reduce((sum, column) => sum + columnWidth(column), 0);

  const handleKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, row: GridRow): void => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(row.original);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const sibling =
        event.key === 'ArrowDown'
          ? event.currentTarget.nextElementSibling
          : event.currentTarget.previousElementSibling;
      if (sibling instanceof HTMLElement) sibling.focus();
    }
  };

  return (
    <div ref={scrollRef} className="relative min-h-0 flex-1 overflow-auto rounded-lg border bg-background">
      <table
        className="grid text-sm"
        style={{ width: totalWidth, minWidth: '100%' }}
        aria-label={label}
        aria-rowcount={visibleRows.length + 1}
      >
        <thead className="sticky top-0 z-10 grid border-b bg-muted/95 backdrop-blur">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id} className="flex" aria-rowindex={1}>
              <th
                scope="col"
                className="flex shrink-0 items-center px-3 text-xs font-medium text-muted-foreground"
                style={{ width: INDEX_COLUMN_WIDTH }}
              >
                <span className="sr-only">{t('grid.rowNumber')}</span>#
              </th>
              {group.headers.map((header) => {
                const sorted = serverSort
                  ? serverSort.sort?.key === header.column.id
                    ? serverSort.sort.desc
                      ? 'desc'
                      : 'asc'
                    : false
                  : header.column.getIsSorted();
                const column = byKey.get(header.column.id);
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    className="flex shrink-0"
                    style={{ width: column ? columnWidth(column) : 160 }}
                  >
                    <button
                      type="button"
                      onClick={
                        serverSort
                          ? () => serverSort.onSortChange(nextSort(serverSort.sort, header.column.id))
                          : header.column.getToggleSortingHandler()
                      }
                      className={cn(
                        'group flex h-9 w-full items-center gap-1.5 px-3 text-left text-xs font-semibold',
                        'hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset',
                        column?.type === 'number' && 'flex-row-reverse text-right',
                      )}
                      title={header.column.id === column?.label ? undefined : header.column.id}
                    >
                      <span className="min-w-0 truncate">
                        <table.FlexRender header={header} />
                      </span>
                      {sorted === 'asc' ? (
                        <ArrowUpIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                      ) : sorted === 'desc' ? (
                        <ArrowDownIcon className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                      ) : (
                        <ArrowUpDownIcon
                          className="size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-50"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="relative grid" style={{ height: virtualizer.getTotalSize() }}>
          {virtualizer.getVirtualItems().map((item) => {
            const row = visibleRows[item.index];
            if (!row) return null;
            const selected = row.original.index === selectedIndex;
            return (
              <tr
                key={row.id}
                data-index={item.index}
                aria-rowindex={item.index + 2}
                aria-selected={selected}
                tabIndex={0}
                onClick={() => onSelect(row.original)}
                onKeyDown={(event) => handleKeyDown(event, row)}
                className={cn(
                  'absolute flex w-full cursor-pointer border-b border-border/60 outline-none',
                  'hover:bg-accent/60 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
                  item.index % 2 === 1 && 'bg-muted/30',
                  selected && 'bg-primary/10 hover:bg-primary/15',
                )}
                style={{ transform: `translateY(${item.start}px)`, height: ROW_HEIGHT }}
              >
                <td
                  className={cn(
                    'flex shrink-0 items-center border-l-2 border-transparent px-3 text-xs text-muted-foreground tabular-nums',
                    selected && 'border-primary',
                  )}
                  style={{ width: INDEX_COLUMN_WIDTH }}
                >
                  {rowNumberOffset + row.original.index + 1}
                </td>
                {row.getAllCells().map((cell) => {
                  const column = byKey.get(cell.column.id);
                  const value = cell.getValue() as CellValue;
                  const text = formatValue(
                    value,
                    column?.type === 'date' ? { type: 'date' } : undefined,
                    locale,
                  );
                  return (
                    <td
                      key={cell.id}
                      className={cn(
                        'flex shrink-0 items-center px-3',
                        column?.type === 'number' && 'justify-end tabular-nums',
                        value === undefined && 'text-muted-foreground',
                      )}
                      style={{ width: column ? columnWidth(column) : 160 }}
                    >
                      <span className="truncate" title={text}>
                        {value === undefined ? '-' : text}
                      </span>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
