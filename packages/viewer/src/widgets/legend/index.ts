import { LegendWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ListIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const legendWidget = defineWidget({
  type: 'legend',
  title: 'Legend',
  icon: ListIcon,
  configSchema: LegendWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./LegendWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
