import { SearchWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { SearchIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const searchWidget = defineWidget({
  type: 'search',
  title: 'Search',
  icon: SearchIcon,
  configSchema: SearchWidgetConfigSchema,
  placements: ['map-control', 'panel'],
  mapControlSize: 'wide',
  component: lazyWidget(() => import('./SearchWidget')),
  description: 'Find addresses, places and features of your layers.',
  settings: lazy(() => import('./settings/SearchSettings')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
