import type { Popup } from '@ignaciofagian/gisbuilder-config';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import { useState } from 'react';
import { SafeHtml } from '@/components/safe-html';
import { Button } from '@/components/ui/button';
import { useCoreTranslation } from '@/core/i18n';
import { formatValue, renderTemplate } from '@/lib/format';
import type { IdentifiedFeature } from '../layers/types';

export interface PopupContentProps {
  features: readonly IdentifiedFeature[];
  layerTitles: ReadonlyMap<string, string>;
  locale: string;
}

/** Popup body for one or more identified features, with paging. */
export function PopupContent({ features, layerTitles, locale }: PopupContentProps) {
  const [index, setIndex] = useState(0);
  const { t } = useCoreTranslation();
  const feature = features[index];
  if (!feature) return null;

  const layerTitle = feature.sourceTitle ?? layerTitles.get(feature.layerId) ?? feature.layerId;
  const title = feature.popup?.title
    ? renderTemplate(feature.popup.title, feature.properties, { locale, fields: feature.popup.fields })
    : undefined;

  return (
    <div className="flex max-h-[min(20rem,var(--popup-max-height,20rem))] w-64 max-w-[70vw] flex-col">
      <header className="border-b px-3 py-2 pr-8">
        <p className="text-xs text-muted-foreground">{layerTitle}</p>
        {title && <h3 className="text-sm font-semibold">{title}</h3>}
      </header>
      <div className="overflow-y-auto px-3 py-2">
        <FeatureBody feature={feature} popup={feature.popup} locale={locale} />
      </div>
      {features.length > 1 && (
        <footer className="flex items-center justify-between border-t px-2 py-1 text-xs text-muted-foreground">
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('popup.previous')}
            disabled={index === 0}
            onClick={() => setIndex((current) => current - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <span>
            {t('popup.pageOf', {
              index: (index + 1).toLocaleString(locale),
              total: features.length.toLocaleString(locale),
            })}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={t('popup.next')}
            disabled={index === features.length - 1}
            onClick={() => setIndex((current) => current + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </footer>
      )}
    </div>
  );
}

function FeatureBody({
  feature,
  popup,
  locale,
}: {
  feature: IdentifiedFeature;
  popup?: Popup;
  locale: string;
}) {
  if (popup?.description) {
    const html = renderTemplate(popup.description, feature.properties, {
      locale,
      fields: popup.fields,
      escape: true,
    });
    return <SafeHtml html={html} />;
  }

  const rows =
    popup && popup.fields.length > 0
      ? popup.fields.map((field) => ({
          key: field.field,
          label: field.label ?? field.field,
          value: valueOf(feature.properties, field.field),
          field,
        }))
      : Object.entries(feature.properties).map(([key, value]) => ({
          key,
          label: key,
          value,
          field: undefined,
        }));

  return (
    <table className="w-full text-xs">
      <tbody>
        {rows.map((row) => {
          const formatted = formatValue(row.value, row.field, locale);
          return (
            <tr key={row.key} className="border-b last:border-0 align-top">
              <th className="py-1 pr-2 text-left font-medium text-muted-foreground">{row.label}</th>
              <td className="py-1 break-words">
                {row.field?.type === 'url' && formatted ? (
                  <a
                    href={formatted}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-primary underline"
                  >
                    {formatted}
                  </a>
                ) : (
                  formatted
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Case-insensitive attribute lookup, matching ArcGIS behaviour. */
function valueOf(properties: Record<string, unknown>, field: string): unknown {
  if (field in properties) return properties[field];
  const key = Object.keys(properties).find((candidate) => candidate.toLowerCase() === field.toLowerCase());
  return key === undefined ? undefined : properties[key];
}
