import { MeasureWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { RulerIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const measureWidget = defineWidget({
  type: 'measure',
  title: 'Measure',
  icon: RulerIcon,
  description: 'Measures distances and areas, and reads point coordinates.',
  configSchema: MeasureWidgetConfigSchema,
  placements: ['panel', 'map-control'],
  component: lazy(() => import('./MeasureWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
