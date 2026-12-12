import { MeasureWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { RulerIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const measureWidget = defineWidget({
  type: 'measure',
  title: 'Measure',
  icon: RulerIcon,
  description: 'Measures distances and areas, and reads point coordinates.',
  configSchema: MeasureWidgetConfigSchema,
  placements: ['panel', 'map-control'],
  component: lazyWidget(() => import('./MeasureWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
