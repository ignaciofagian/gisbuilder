import { LocateWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { LocateFixedIcon } from 'lucide-react';
import { lazy } from 'react';
import { widgetMessages } from '@/core/i18n/messages';
import { defineWidget } from '@/core/widgets/types';

export const locateWidget = defineWidget({
  type: 'locate',
  title: 'My location',
  icon: LocateFixedIcon,
  configSchema: LocateWidgetConfigSchema,
  placements: ['map-control'],
  component: lazy(() => import('./LocateWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
