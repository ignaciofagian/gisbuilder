import type { PopupField } from '@ignaciofagian/gisbuilder-config';

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

/** Formats an attribute value for display according to its popup field definition. */
export function formatValue(
  value: unknown,
  field: Pick<PopupField, 'type' | 'format'> | undefined,
  locale: string,
): string {
  if (value === null || value === undefined || value === '') return '';
  const type = field?.type ?? 'string';
  const format = field?.format;

  if (type === 'date') {
    const date = toDate(value);
    if (!date) return String(value);
    const dateStyle = format?.dateStyle ?? 'medium';
    // A date without a time is the same day everywhere: in local time it would be a day early in the Americas.
    if (typeof value === 'string' && DATE_ONLY.test(value))
      return new Intl.DateTimeFormat(locale, { dateStyle, timeZone: 'UTC' }).format(date);
    return new Intl.DateTimeFormat(locale, {
      dateStyle,
      ...(format?.timeStyle ? { timeStyle: format.timeStyle } : {}),
    }).format(date);
  }

  if (typeof value === 'number') {
    return new Intl.NumberFormat(locale, {
      useGrouping: format?.grouping ?? true,
      ...(format?.digits !== undefined
        ? { minimumFractionDigits: format.digits, maximumFractionDigits: format.digits }
        : { maximumFractionDigits: 6 }),
    }).format(value);
  }

  return String(value);
}

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (typeof value === 'number' || typeof value === 'string') {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

const HTML_ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (char) => HTML_ESCAPES[char] ?? char);
}

const PLACEHOLDER = /\{([^{}]+)\}/g;

/**
 * Replaces `{FIELD}` placeholders with formatted attribute values.
 * Field lookups are case-insensitive, as they are in ArcGIS popups.
 */
export function renderTemplate(
  template: string,
  attributes: Record<string, unknown>,
  options: { locale: string; fields?: readonly PopupField[]; escape?: boolean },
): string {
  const lowerCaseKeys = new Map(Object.keys(attributes).map((key) => [key.toLowerCase(), key]));
  const fieldsByName = new Map((options.fields ?? []).map((field) => [field.field.toLowerCase(), field]));

  return template.replace(PLACEHOLDER, (match, rawName: string) => {
    const name = rawName.trim();
    const key = lowerCaseKeys.get(name.toLowerCase());
    if (key === undefined) return match;
    const formatted = formatValue(attributes[key], fieldsByName.get(name.toLowerCase()), options.locale);
    return options.escape ? escapeHtml(formatted) : formatted;
  });
}
