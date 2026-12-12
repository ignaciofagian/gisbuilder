import type { Feature } from 'geojson';
import type { FieldInfo } from './arcgis-rest';
// Thin wrapper around the attribute table's CSV helpers (column inference and
// CSV-injection-safe cells), so every widget exports the same CSV dialect.
// Those helpers are generic; once that widget settles they belong in `lib/`.
import { inferColumns, toCellValue } from '@/widgets/attribute-table/columns';
import { downloadCsv, toCsv } from '@/widgets/attribute-table/csv-export';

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
