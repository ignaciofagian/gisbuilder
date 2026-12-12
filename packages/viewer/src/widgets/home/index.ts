import { HomeWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { HouseIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const homeWidget = defineWidget({
  type: 'home',
  title: 'Default extent',
  icon: HouseIcon,
  configSchema: HomeWidgetConfigSchema,
  placements: ['map-control'],
  component: lazyWidget(() => import('./HomeWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
