import { QueryWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { TextSearchIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const queryWidget = defineWidget({
  type: 'query',
  title: 'Query',
  icon: TextSearchIcon,
  description: 'Runs predefined attribute and spatial queries and lists the matching features.',
  configSchema: QueryWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./QueryWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
