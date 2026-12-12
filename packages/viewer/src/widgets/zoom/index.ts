import { ZoomWidgetConfigSchema } from '@ignaciofagian/gisbuilder-config';
import { ZoomInIcon } from 'lucide-react';
import { widgetMessages } from '@/core/i18n/messages';
import { lazyWidget } from '@/core/widgets/lazy-widget';
import { defineWidget } from '@/core/widgets/types';

export const zoomWidget = defineWidget({
  type: 'zoom',
  title: 'Zoom',
  icon: ZoomInIcon,
  configSchema: ZoomWidgetConfigSchema,
  placements: ['map-control'],
  component: lazyWidget(() => import('./ZoomWidget')),
  messages: widgetMessages(import.meta.glob('./nls/*.json')),
});
