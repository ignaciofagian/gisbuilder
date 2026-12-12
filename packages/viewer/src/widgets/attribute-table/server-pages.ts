import type { FeatureCollection } from 'geojson';
import { combineWhere } from '@/core/layers/filters';
import { arcgisRequest } from '@/lib/arcgis-rest';
import type { BoundingBox } from '@/lib/geometry';
import type { AttributeColumn } from '@/lib/table/columns';
import { toTable, type LoadedTable, type PagedSource } from './load-features';

/*
 * Server-side paging of large ArcGIS layers: each page, the sort order, the
 * search and the extent filter are sent to the layer's `query` operation.
 */

export const PAGE_SIZE = 100;

export interface ColumnSort {
  key: string;
  desc: boolean;
}

export interface PageRequest {
  page: number;
  sort: ColumnSort | null;
  search: string;
  extent: BoundingBox | null;
}

const quote = (text: string): string => `'${text.replace(/'/g, "''")}'`;

/** SQL matching rows whose text columns contain `term` (and number columns equal to it, when it is a number). */
export function searchWhere(columns: readonly AttributeColumn[], term: string): string | undefined {
  const trimmed = term.trim();
  if (!trimmed) return undefined;
  const pattern = quote(`%${trimmed.toUpperCase().replace(/[%_]/g, '')}%`);
  const clauses = columns
    .filter((column) => column.type === 'string')
    .map((column) => `UPPER(${column.key}) LIKE ${pattern}`);
  const number = Number(trimmed.replace(',', '.'));
  if (trimmed !== '' && Number.isFinite(number)) {
    for (const column of columns.filter((candidate) => candidate.type === 'number')) {
      clauses.push(`${column.key} = ${number}`);
    }
  }
  return clauses.length > 0 ? clauses.join(' OR ') : '1=0';
}

function filterParams(source: PagedSource, request: PageRequest): Record<string, string | number | boolean> {
  return {
    where: combineWhere(source.where, searchWhere(source.columns, request.search)) ?? '1=1',
    ...(request.extent
      ? {
          geometry: request.extent.join(','),
          geometryType: 'esriGeometryEnvelope',
          inSR: 4326,
          spatialRel: 'esriSpatialRelIntersects',
        }
      : {}),
  };
}

function orderBy(source: PagedSource, sort: ColumnSort | null): string {
  // Paging needs a stable order: the object id breaks ties.
  const objectId = source.fields.find((field) => field.type === 'esriFieldTypeOID')?.name;
  const parts = sort ? [`${sort.key} ${sort.desc ? 'DESC' : 'ASC'}`] : [];
  if (objectId && objectId !== sort?.key) parts.push(`${objectId} ASC`);
  return parts.join(',');
}

export interface LoadedPage {
  table: LoadedTable;
  /** Rows matching the search and extent filters. */
  total: number;
}

/** One page of a paged table, with the number of matching rows. */
export async function queryPage(
  source: PagedSource,
  request: PageRequest,
  signal: AbortSignal,
): Promise<LoadedPage> {
  const filters = filterParams(source, request);
  const filtered = request.search.trim() !== '' || request.extent !== null;
  const [count, page] = await Promise.all([
    filtered
      ? arcgisRequest<{ count?: number }>(
          `${source.url}/query`,
          { ...filters, returnCountOnly: true },
          signal,
        ).then((response) => response.count ?? 0)
      : Promise.resolve(source.total),
    arcgisRequest<FeatureCollection>(
      `${source.url}/query`,
      {
        ...filters,
        f: 'geojson',
        outFields: '*',
        returnGeometry: true,
        outSR: 4326,
        orderByFields: orderBy(source, request.sort),
        resultOffset: request.page * PAGE_SIZE,
        resultRecordCount: PAGE_SIZE,
      },
      signal,
    ),
  ]);
  return {
    table: toTable(page.features ?? [], { truncated: false, columns: source.columns }),
    total: count,
  };
}
