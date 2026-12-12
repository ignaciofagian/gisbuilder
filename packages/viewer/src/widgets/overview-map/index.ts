import { OverviewMapWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { MapIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const overviewMapWidget = defineWidget({
  type: 'overview-map',
  title: 'Overview map',
  icon: MapIcon,
  description: 'A small inset map showing the current extent; drag the box to pan.',
  configSchema: OverviewMapWidgetConfigSchema,
  placements: ['map-control'],
  mapControlSize: 'wide',
  component: lazyWidget(() => import('./OverviewMapWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
