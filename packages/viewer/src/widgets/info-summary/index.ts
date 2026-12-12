import { InfoSummaryWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ListChecksIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const infoSummaryWidget = defineWidget({
  type: 'info-summary',
  title: 'Info Summary',
  icon: ListChecksIcon,
  description: 'Counts and lists the features of selected layers in the current map extent.',
  configSchema: InfoSummaryWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./InfoSummaryWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
