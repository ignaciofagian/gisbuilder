import type { PopupField } from '@ignaciofagian/gisbuilder-config';
import type { Feature } from 'geojson';
import { formatValue, renderTemplate } from '@/lib/format';
import { boundsOf, type BoundingBox } from '@/lib/geometry';

export interface ResultItem {
  /** Stable key within one result set. */
  key: string;
  title: string;
  details: { label: string; value: string }[];
  bounds: BoundingBox | null;
  feature: Feature;
}

function lookup(properties: Record<string, unknown>, name: string): [string, unknown] | undefined {
  const lower = name.toLowerCase();
  return Object.entries(properties).find(([key]) => key.toLowerCase() === lower);
}

/** List entries for query results: a title from the template (first attribute otherwise) and detail fields. */
export function toResultItems(
  features: readonly Feature[],
  options: {
    titleTemplate: string | undefined;
    detailFields: readonly string[];
    fields: readonly PopupField[];
    locale: string;
    /** Title of a feature without a usable title, from its 1-based position. */
    untitled: (position: number) => string;
  },
): ResultItem[] {
  const fieldsByName = new Map(options.fields.map((field) => [field.field.toLowerCase(), field]));
  return features.map((feature, index) => {
    const properties = feature.properties ?? {};
    const fallback = Object.entries(properties).find(
      ([, value]) => value !== null && value !== undefined && value !== '',
    );
    const title = options.titleTemplate
      ? renderTemplate(options.titleTemplate, properties, { locale: options.locale, fields: options.fields })
      : fallback
        ? formatValue(fallback[1], fieldsByName.get(fallback[0].toLowerCase()), options.locale)
        : options.untitled(index + 1);
    const details = options.detailFields.flatMap((name) => {
      const entry = lookup(properties, name);
      if (!entry || entry[1] === null || entry[1] === undefined || entry[1] === '') return [];
      const field = fieldsByName.get(entry[0].toLowerCase());
      return [{ label: field?.label ?? entry[0], value: formatValue(entry[1], field, options.locale) }];
    });
    return {
      key: `${feature.id ?? index}`,
      title: title.trim() || options.untitled(index + 1),
      details,
      bounds: feature.geometry ? boundsOf(feature) : null,
      feature,
    };
  });
}
