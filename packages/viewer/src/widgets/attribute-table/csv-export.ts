import type { AttributeColumn, CellValue } from './columns';

/** Characters that make spreadsheet apps evaluate a cell as a formula. */
const FORMULA_PREFIX = /^[=+\-@\t\r]/;

function csvCell(value: CellValue, column: AttributeColumn): string {
  if (value === undefined) return '';
  let text: string;
  if (column.type === 'date' && typeof value === 'number') {
    const date = new Date(value);
    text = Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
  } else {
    text = String(value);
    // Neutralize spreadsheet formulas in text values (CSV injection).
    if (typeof value === 'string' && FORMULA_PREFIX.test(text)) text = `'${text}`;
  }
  return /[",\r\n]/.test(text) || text.trim() !== text ? `"${text.replaceAll('"', '""')}"` : text;
}

/** RFC 4180 CSV with a header row of column labels. */
export function toCsv(
  columns: readonly AttributeColumn[],
  rows: readonly Readonly<Record<string, CellValue>>[],
): string {
  const header = columns.map((column) => csvCell(column.label, { ...column, type: 'string' })).join(',');
  const lines = rows.map((row) => columns.map((column) => csvCell(row[column.key], column)).join(','));
  return [header, ...lines].join('\r\n');
}

/** Saves CSV text as a file. A byte order mark makes spreadsheet apps detect UTF-8. */
export function downloadCsv(csv: string, fileName: string): void {
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
