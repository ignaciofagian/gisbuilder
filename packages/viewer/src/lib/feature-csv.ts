import type { Feature } from 'geojson';
import type { FieldInfo } from './arcgis-rest';
// Every widget exports the same CSV dialect: column inference and
// CSV-injection-safe cells come from `lib/table`.
import { inferColumns, toCellValue } from './table/columns';
import { downloadCsv, toCsv } from './table/csv';

/** Downloads the attributes of features as a CSV file (columns from the field infos, or inferred). */
export function exportFeaturesCsv(
  features: readonly Feature[],
  fields: readonly FieldInfo[] | undefined,
  fileName: string,
): void {
  const rows = features.map((feature) => feature.properties ?? {});
  const columns = inferColumns(rows, fields);
  const cells = rows.map((row) =>
    Object.fromEntries(columns.map((column) => [column.key, toCellValue(row[column.key])])),
  );
  downloadCsv(toCsv(columns, cells), fileName);
}
