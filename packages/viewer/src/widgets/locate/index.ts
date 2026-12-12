import { LocateWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { LocateFixedIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const locateWidget = defineWidget({
  type: 'locate',
  title: 'My location',
  icon: LocateFixedIcon,
  configSchema: LocateWidgetConfigSchema,
  placements: ['map-control'],
  component: lazyWidget(() => import('./LocateWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
