import { LegendWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ListIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const legendWidget = defineWidget({
  type: 'legend',
  title: 'Legend',
  icon: ListIcon,
  configSchema: LegendWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./LegendWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
