import { IndicatorWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { GaugeIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const indicatorWidget = defineWidget({
  type: 'indicator',
  title: 'Indicator',
  icon: GaugeIcon,
  description: 'A statistic of a layer as a big number, a gauge or a bar, for dashboards.',
  configSchema: IndicatorWidgetConfigSchema,
  placements: ['panel'],
  component: lazy(() => import('./IndicatorWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
