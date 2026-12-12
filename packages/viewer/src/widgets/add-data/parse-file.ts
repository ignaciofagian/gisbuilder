import type { AddDataFileFormat } from '@ignaciofagian/gisbuilder-config';
import type { FeatureCollection } from 'geojson';
import type { Translate } from '@/core/i18n';
import { detectCoordinateColumns, rowsToPoints } from './csv';
import { baseName } from './formats';
import { parseGeoJson, toFeatureCollection } from '@/lib/geojson';

export interface ParsedDataset {
  title: string;
  collection: FeatureCollection;
  /** Non-fatal problems to report to the user. */
  warnings: string[];
}

function parseXml(text: string, t: Translate): Document {
  const document = new DOMParser().parseFromString(text, 'text/xml');
  if (document.getElementsByTagName('parsererror').length > 0) throw new Error(t('errors.invalidXml'));
  return document;
}

async function parseCsv(text: string, title: string, t: Translate, locale: string): Promise<ParsedDataset> {
  const { default: Papa } = await import('papaparse');
  const result = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    dynamicTyping: true,
    skipEmptyLines: true,
  });
  const headers = result.meta.fields ?? [];
  const columns = detectCoordinateColumns(headers);
  if (!columns) {
    throw new Error(t('errors.noCoordinateColumns'));
  }
  const { collection, skipped } = rowsToPoints(result.data, columns);
  const warnings =
    skipped > 0
      ? [t('warnings.skippedRows', { count: skipped, formatted: skipped.toLocaleString(locale) })]
      : [];
  return { title, collection, warnings };
}

/**
 * Reads a local file into one or more datasets (a zipped shapefile may
 * contain several layers). Parsers are loaded on demand to keep the
 * widget light until it is used. User-facing errors and warnings are
 * translated with `t`; counts are formatted with `locale`.
 */
export async function parseDataFile(
  file: File,
  format: AddDataFileFormat,
  t: Translate,
  locale: string,
): Promise<ParsedDataset[]> {
  const title = baseName(file.name);
  switch (format) {
    case 'geojson':
      return [{ title, collection: parseGeoJson(await file.text()), warnings: [] }];
    case 'kml': {
      const { kml } = await import('@tmcw/togeojson');
      return [{ title, collection: toFeatureCollection(kml(parseXml(await file.text(), t))), warnings: [] }];
    }
    case 'gpx': {
      const { gpx } = await import('@tmcw/togeojson');
      return [{ title, collection: toFeatureCollection(gpx(parseXml(await file.text(), t))), warnings: [] }];
    }
    case 'csv':
      return [await parseCsv(await file.text(), title, t, locale)];
    case 'shapefile': {
      const { parseZip } = await import('shpjs');
      const parsed = await parseZip(await file.arrayBuffer());
      const collections = Array.isArray(parsed) ? parsed : [parsed];
      return collections.map((collection) => ({
        title: collections.length > 1 && collection.fileName ? baseName(collection.fileName) : title,
        collection: toFeatureCollection(collection),
        warnings: [],
      }));
    }
  }
}
