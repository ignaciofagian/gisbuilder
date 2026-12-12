import { ChartWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ChartColumnIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const chartWidget = defineWidget({
  type: 'chart',
  title: 'Chart',
  icon: ChartColumnIcon,
  description: 'Column, bar, line and pie charts of layer data, following the map extent.',
  configSchema: ChartWidgetConfigSchema,
  placements: ['panel'],
  component: lazyWidget(() => import('./ChartWidget')),
  settings: lazy(() => import('./settings/ChartSettings')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
