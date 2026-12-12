import { FilterWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { FunnelIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const filterWidget = defineWidget({
  type: 'filter',
  title: 'Filter',
  icon: FunnelIcon,
  description: 'Toggleable attribute filters that narrow what layers show on the map.',
  configSchema: FilterWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./FilterWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
